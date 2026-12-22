/**
 * CodAnime birleşik Cloudflare Worker.
 *
 * Kullanıcı kurulumu (tek dosya, iki iş):
 *   1) /proxy       HLS video proxy + kenar önbelleği (reklamsız, bant genişliği sınırsız)
 *   2) /room        Ortak izleme WebSocket odaları (10 kişiye kadar) + sesli sohbet sinyalleşmesi
 *   3) /health      Durum kontrolü
 *
 * Gereken tek bağ: Durable Object (sınıf adı PartyRoom, değişken adı PARTY_ROOM).
 * D1 veya başka bir harici servis gerekmez.
 *
 * Cihazlar arası hızlı aktarım (/transfer) d1.codanime.net üzerinden yapılır.
 * Aynı dosya orada DB adlı D1 bağıyla çalışır; DB bağı varsa /transfer uçları
 * otomatik açılır (tablo: transfers).
 */

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges",
  "Access-Control-Allow-Private-Network": "true",
};

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const TEST_PAGE_HTML = [
  '<!doctype html><html lang="tr"><head><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1">',
  "<title>CodAnime Worker</title>",
  "<style>body{font:15px/1.5 system-ui,sans-serif;max-width:760px;margin:40px auto;padding:0 16px;background:#0b0b0f;color:#e8e8ef}",
  "h1{font-size:20px}input{width:100%;padding:10px;border-radius:8px;border:1px solid #333;background:#15151c;color:#e8e8ef}",
  "button{margin-top:10px;padding:10px 18px;border-radius:8px;border:0;background:#2f6fed;color:#fff;font-weight:600}",
  "pre{white-space:pre-wrap;word-break:break-all;background:#15151c;padding:12px;border-radius:8px;max-height:340px;overflow:auto}",
  ".ok{color:#43d17a}.err{color:#ff6b6b}</style></head><body>",
  "<h1>CodAnime Worker — çalışıyor</h1>",
  "<p>Bu adres video proxy ve ortak izleme (10 kişi + sesli sohbet) için kullanılır.</p>",
  "<p>Video proxy testi:</p>",
  '<input id="u" placeholder="https://.../master.m3u8" value="https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8">',
  '<input id="r" placeholder="Referer (opsiyonel)" style="margin-top:8px">',
  '<button onclick="run()">Test et</button><p id="s"></p><pre id="o"></pre>',
  "<script>",
  'async function run(){var u=document.getElementById("u").value.trim();',
  'var r=document.getElementById("r").value.trim();var o=document.getElementById("o");var s=document.getElementById("s");',
  's.textContent="Yükleniyor...";s.className="";o.textContent="";',
  'var q="/proxy?url="+encodeURIComponent(u)+(r?"&referer="+encodeURIComponent(r):"");',
  'try{var t0=performance.now();var res=await fetch(q);var body=await res.text();var ms=Math.round(performance.now()-t0);',
  'if(res.ok&&body.indexOf("#EXTM3U")===0){s.textContent="BAŞARILI ("+res.status+", "+ms+" ms) — manifest okundu ve proxy\'lendi.";s.className="ok";}',
  'else{s.textContent="BAŞARISIZ ("+res.status+") — "+ms+" ms";s.className="err";}',
  "o.textContent=body.slice(0,1500);}catch(e){s.textContent=\"HATA: \"+e.message;s.className=\"err\";}}",
  "</script></body></html>",
].join("\n");

/* ------------------------------------------------------------------ */
/* 1) HLS PROXY                                                       */
/* ------------------------------------------------------------------ */

const MANIFEST_CACHE_SECONDS = 60;
const SEGMENT_CACHE_SECONDS = 7 * 24 * 60 * 60;
const MANIFEST_TYPE = "application/vnd.apple.mpegurl";

const FLIX_IMAGE_SEGMENT_XOR_KEY = new Uint8Array([
  157, 42, 241, 71, 179, 142, 92, 112, 166, 25, 228, 59, 216, 98, 15, 197,
]);

function base64ToBytes(value) {
  const normalized = value.replace(/\s+/g, "");
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function bytesToUtf8(bytes) {
  return new TextDecoder("utf-8").decode(bytes);
}

function decryptFlixManifest(rawBuffer, playlistKey) {
  const trimmed = bytesToUtf8(rawBuffer).trim();
  if (trimmed.startsWith("#EXTM3U") || !playlistKey) return trimmed;
  try {
    const key = base64ToBytes(playlistKey);
    const payload = base64ToBytes(trimmed);
    const out = new Uint8Array(payload.length);
    for (let i = 0; i < payload.length; i += 1) out[i] = payload[i] ^ key[i % key.length];
    const text = bytesToUtf8(out).trim();
    if (text.startsWith("#EXTM3U")) return text;
  } catch {
    // Şifre çözülemezse ham gövde kullanılır.
  }
  return trimmed;
}

function unwrapFlixImageSegment(rawBuffer, skipXor = false) {
  const bytes = new Uint8Array(rawBuffer);
  let offset = 0;
  let needsXor = false;

  const isWebp =
    bytes.length > 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;

  const isPng =
    bytes.length > 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;

  if (isWebp) {
    offset = 12;
    needsXor = bytes[offset] !== 0x47;
  } else if (isPng) {
    offset = 8;
    needsXor = bytes[offset] !== 0x47;
  }

  if (!offset) return { body: bytes, unwrapped: false };

  const out = bytes.slice(offset);
  // AES-128 şifreli parçada başlık atılır, XOR uygulanmaz; aksi halde
  // hls.js şifreyi çözemez ve parça bozulur.
  if (needsXor && !skipXor) {
    for (let i = 0; i < out.length; i += 1) {
      out[i] ^= FLIX_IMAGE_SEGMENT_XOR_KEY[i % FLIX_IMAGE_SEGMENT_XOR_KEY.length];
    }
  }
  return { body: out, unwrapped: true };
}

function contentLength(body) {
  return body ? String(body.byteLength) : undefined;
}

function matchesSignature(bytes, signature, offset = 0) {
  if (bytes.length < offset + signature.length) return false;
  for (let i = 0; i < signature.length; i += 1) {
    if (bytes[offset + i] !== signature[i]) return false;
  }
  return true;
}

function resolveMediaContentType(body, urlWithoutQuery, upstreamContentType, unwrapped) {
  const lowerUrl = urlWithoutQuery.toLowerCase();
  if (lowerUrl.endsWith(".ogg") || lowerUrl.endsWith(".oga")) return "audio/ogg";
  if (lowerUrl.endsWith(".vtt")) return "text/vtt; charset=utf-8";
  if (lowerUrl.endsWith(".srt")) return "text/plain; charset=utf-8";
  if (lowerUrl.endsWith(".ass") || lowerUrl.endsWith(".ssa")) return "text/x-ssa; charset=utf-8";
  if (matchesSignature(body, [0x23, 0x45, 0x58, 0x54, 0x4d, 0x33, 0x55])) return MANIFEST_TYPE;
  if (body.length > 0 && body[0] === 0x47) return "video/mp2t";
  if (matchesSignature(body, [0x66, 0x74, 0x79, 0x70], 4)) return "video/mp4";
  if (matchesSignature(body, [0x1a, 0x45, 0xdf, 0xa3])) return "video/webm";
  if (upstreamContentType.startsWith("video/") || upstreamContentType.startsWith("audio/")) {
    return upstreamContentType;
  }
  if (unwrapped || lowerUrl.endsWith(".ts")) return "video/mp2t";
  return "application/octet-stream";
}

function buildProxyPath(requestUrl) {
  const { pathname } = new URL(requestUrl);
  return pathname && pathname !== "/" ? pathname : "/proxy";
}

function rewriteManifest(manifestText, options) {
  const { targetUrl, referer, headersParam, playlistKey, proxyPath, workerOrigin } = options;
  const urlWithoutQuery = targetUrl.split("?")[0];
  const origin = new URL(targetUrl).origin;
  const manifestOrigin = options.manifestOrigin || origin;
  const baseUrl = urlWithoutQuery.substring(0, urlWithoutQuery.lastIndexOf("/") + 1);

  const manifestEncrypted = /^#EXT-X-KEY:/m.test(manifestText);
  const buildProxyUrl = (absoluteUrl, includePlaylistKey, encrypted = false) => {
    const params = new URLSearchParams();
    params.set("url", absoluteUrl);
    if (referer) params.set("referer", referer);
    if (headersParam) params.set("headers", headersParam);
    if (includePlaylistKey && playlistKey) params.set("playlist_key", playlistKey);
    if (encrypted) params.set("enc", "1");
    params.set("manifest_origin", manifestOrigin);
    // Mutlak adres kullan: göreli `/proxy?...` tarayıcıda sayfanın kökenine
    // (site veya tauri://localhost) çözülür ve video açılmaz. Worker'ın kendi
    // adresiyle mutlak URL üretmek bu sorunu önler.
    const base = workerOrigin ? `${workerOrigin}${proxyPath}` : proxyPath;
    return `${base}?${params.toString()}`;
  };

  return manifestText
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) {
        if (
          trimmed.startsWith("#EXT-X-KEY:") ||
          trimmed.startsWith("#EXT-X-MAP:") ||
          trimmed.startsWith("#EXT-X-MEDIA:")
        ) {
          return trimmed.replace(/URI="([^"]+)"/g, (_match, uriStr) => {
            const absoluteUri = uriStr.startsWith("http")
              ? uriStr
              : new URL(uriStr, baseUrl).toString();
            const isChildManifest =
              absoluteUri.split("?")[0].endsWith(".m3u8") || trimmed.startsWith("#EXT-X-MEDIA:");
            return `URI="${buildProxyUrl(absoluteUri, isChildManifest)}"`;
          });
        }
        return line;
      }

      let segmentUrl = trimmed;
      if (!segmentUrl.startsWith("http://") && !segmentUrl.startsWith("https://")) {
        segmentUrl = segmentUrl.startsWith("/")
          ? `${origin}${segmentUrl}`
          : new URL(segmentUrl, baseUrl).toString();
      }

      const isChildPlaylist =
        segmentUrl.split("?")[0].endsWith(".m3u8") || manifestText.includes("#EXT-X-STREAM-INF");
      return buildProxyUrl(segmentUrl, isChildPlaylist, manifestEncrypted);
    })
    .join("\n");
}

function cacheKeyRequest(request, targetUrl, referer, headersParam, playlistKey, encParam) {
  const keyUrl = new URL("/__proxy-cache", request.url);
  keyUrl.searchParams.set("url", targetUrl);
  if (referer) keyUrl.searchParams.set("referer", referer);
  if (headersParam) keyUrl.searchParams.set("headers", headersParam);
  if (playlistKey) keyUrl.searchParams.set("playlist_key", playlistKey);
  if (encParam) keyUrl.searchParams.set("enc", encParam);
  return new Request(keyUrl.toString(), { method: "GET" });
}

async function fetchUpstream(targetUrl, referer, refererOrigin, customHeaders, extraHeaders, manifestOrigin) {
  const baseHeaders = {
    "User-Agent": BROWSER_UA,
    Accept: "*/*",
    "Accept-Language": "en-US,en;q=0.9",
    ...customHeaders,
    ...extraHeaders,
  };
  // customHeaders içinden Referer/Origin çıkar: aday listesi bunları kendisi ayarlar.
  delete baseHeaders.Referer;
  delete baseHeaders.referer;
  delete baseHeaders.Origin;
  delete baseHeaders.origin;

  const targetOrigin = new URL(targetUrl).origin;
  const targetHost = new URL(targetUrl).hostname.toLowerCase();

  // Referer adayları: sağlanan, manifest kökeni, özel başlıklar, fernbucket için
  // bilinen CDN kökenleri, hedefin kendi kökeni ve sağlayıcı kökeni.
  const candidates = [];
  const addCandidate = (value) => {
    const trimmed = String(value || "").trim();
    if (!trimmed) return;
    if (!candidates.includes(trimmed)) candidates.push(trimmed);
  };
  addCandidate(referer);
  addCandidate(manifestOrigin);
  addCandidate(customHeaders.Referer || customHeaders.referer);
  if (targetHost.includes("fernbucket")) {
    addCandidate("https://fetch8.flixcloud.cc/");
    addCandidate("https://flixcloud.cc/");
  }
  addCandidate(`${targetOrigin}/`);
  addCandidate("https://reanime.cz/");

  const attempts = [];
  for (const candidate of candidates) {
    let origin = targetOrigin;
    try {
      origin = new URL(candidate).origin;
    } catch {
      origin = targetOrigin;
    }
    attempts.push({
      ...baseHeaders,
      Referer: candidate,
      Origin: origin,
    });
  }
  // Referer'sız deneme (bazı CDN'ler referer'sız da çalışır).
  attempts.push({ ...baseHeaders });

  let response = null;
  for (const headers of attempts) {
    const attempt = await fetch(targetUrl, { headers, redirect: "follow" });
    response = attempt;
    if (attempt.ok || (attempt.status !== 403 && attempt.status !== 404)) return attempt;
    if (attempt.body) {
      try {
        await attempt.body.cancel();
      } catch {
        /* yoksay */
      }
    }
  }
  return response;
}

async function handleProxy(request, ctx) {
  const requestUrl = new URL(request.url);
  const searchParams = requestUrl.searchParams;
  const targetUrl = searchParams.get("url") || "";

  if (!targetUrl) {
    return new Response(TEST_PAGE_HTML, {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  let parsedTarget;
  try {
    parsedTarget = new URL(targetUrl);
  } catch {
    return new Response("Invalid url parameter", { status: 400, headers: CORS_HEADERS });
  }
  if (parsedTarget.protocol !== "http:" && parsedTarget.protocol !== "https:") {
    return new Response("Only http/https urls are allowed", { status: 400, headers: CORS_HEADERS });
  }

  const refererParam = searchParams.get("referer") || "";
  const manifestOriginParam = searchParams.get("manifest_origin") || "";
  const headersParam = searchParams.get("headers") || "";
  const playlistKey = searchParams.get("playlist_key") || "";
  const encParam = searchParams.get("enc") === "1" ? "1" : "";

  let customHeaders = {};
  if (headersParam) {
    try {
      const parsed = JSON.parse(headersParam);
      if (parsed && typeof parsed === "object") customHeaders = parsed;
    } catch {
      // Bozuk JSON yoksayılır.
    }
  }

  const targetOrigin = parsedTarget.origin;
  let referer = refererParam || customHeaders.Referer || customHeaders.referer || "";
  if (
    !referer ||
    referer.includes("localhost") ||
    referer.includes("127.0.0.1") ||
    referer.includes("0.0.0.0")
  ) {
    referer = `${targetOrigin}/`;
  }

  let refererOrigin = targetOrigin;
  try {
    refererOrigin = new URL(referer).origin;
  } catch {
    refererOrigin = targetOrigin;
  }

  const cache = caches.default;
  const cacheKey = cacheKeyRequest(request, targetUrl, referer, headersParam, playlistKey, encParam);
  const rangeHeader = request.headers.get("range");

  if (!rangeHeader) {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
  }

  const urlWithoutQuery = targetUrl.split("?")[0];

  let upstream;
  try {
    upstream = await fetchUpstream(
      targetUrl,
      referer,
      refererOrigin,
      customHeaders,
      rangeHeader ? { Range: rangeHeader } : {},
      manifestOriginParam,
    );
  } catch (error) {
    return new Response(`Proxy upstream error: ${error?.message || "Unknown"}`, {
      status: 502,
      headers: CORS_HEADERS,
    });
  }

  if (!upstream.ok) {
    return new Response(
      `Proxy target returned status: ${upstream.status} ${upstream.statusText}`,
      { status: upstream.status, headers: CORS_HEADERS },
    );
  }

  const contentType = (upstream.headers.get("content-type") || "").toLowerCase();

  const isM3u8Candidate =
    Boolean(playlistKey) ||
    urlWithoutQuery.endsWith(".m3u8") ||
    contentType.includes("mpegurl") ||
    contentType.includes("x-mpegurl") ||
    contentType.includes("vnd.apple.mpegurl");

  if (isM3u8Candidate && upstream.status !== 206) {
    const manifestText = decryptFlixManifest(
      new Uint8Array(await upstream.arrayBuffer()),
      playlistKey || undefined,
    );

    if (manifestText.startsWith("#EXTM3U") || urlWithoutQuery.endsWith(".m3u8")) {
      const rewritten = rewriteManifest(manifestText, {
        targetUrl,
        referer,
        headersParam,
        playlistKey,
        proxyPath: buildProxyPath(request.url),
        workerOrigin: new URL(request.url).origin,
        manifestOrigin: manifestOriginParam || parsedTarget.origin,
      });

      const response = new Response(rewritten, {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          "Content-Type": MANIFEST_TYPE,
          "Cache-Control": `public, max-age=${MANIFEST_CACHE_SECONDS}`,
        },
      });
      ctx.waitUntil(cache.put(cacheKey, response.clone()));
      return response;
    }
  }

  const passthroughHeaders = {
    ...CORS_HEADERS,
    "Content-Type": contentType || "application/octet-stream",
    "Cache-Control": "no-store",
  };
  const acceptRanges = upstream.headers.get("accept-ranges");
  if (acceptRanges) passthroughHeaders["Accept-Ranges"] = acceptRanges;
  const contentRange = upstream.headers.get("content-range");
  if (contentRange) passthroughHeaders["Content-Range"] = contentRange;

  if (upstream.status === 206) {
    const partial = upstream.headers.get("content-length");
    if (partial) passthroughHeaders["Content-Length"] = partial;
    return new Response(upstream.body, { status: 206, headers: passthroughHeaders });
  }

  const lowerUrl = urlWithoutQuery.toLowerCase();
  const isImageWrapped =
    lowerUrl.endsWith(".webp") ||
    lowerUrl.endsWith(".png") ||
    lowerUrl.endsWith(".jpg") ||
    lowerUrl.endsWith(".jpeg");

  if (!isImageWrapped) {
    const streamHeaders = {
      ...CORS_HEADERS,
      "Content-Type": contentType || "application/octet-stream",
      "Cache-Control": `public, max-age=${SEGMENT_CACHE_SECONDS}, immutable`,
    };
    const accept2 = upstream.headers.get("accept-ranges");
    if (accept2) streamHeaders["Accept-Ranges"] = accept2;
    const range2 = upstream.headers.get("content-range");
    if (range2) streamHeaders["Content-Range"] = range2;
    const length2 = upstream.headers.get("content-length");
    if (length2) streamHeaders["Content-Length"] = length2;

    const streamed = new Response(upstream.body, { status: 200, headers: streamHeaders });
    ctx.waitUntil(cache.put(cacheKey, streamed.clone()));
    return streamed;
  }

  const rawBuffer = new Uint8Array(await upstream.arrayBuffer());
  const { body, unwrapped } = unwrapFlixImageSegment(rawBuffer, encParam === "1");
  const finalContentType = resolveMediaContentType(body, urlWithoutQuery, contentType, unwrapped);

  const response = new Response(body, {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": finalContentType,
      "Cache-Control": `public, max-age=${SEGMENT_CACHE_SECONDS}, immutable`,
      "Content-Length": contentLength(body),
    },
  });
  ctx.waitUntil(cache.put(cacheKey, response.clone()));
  return response;
}

/* ------------------------------------------------------------------ */
/* 2) CIHAZLAR ARASI AKTARIM (D1)                                     */
/* ------------------------------------------------------------------ */

const TRANSFER_TTL_MS = 15 * 60 * 1000; // 15 dakika
const TRANSFER_MAX_BYTES = 1_600_000; // D1 satır sınırının altında güvenli sınır
const TRANSFER_ID_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function makeTransferId(length = 10) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let id = "";
  for (let i = 0; i < length; i += 1) {
    id += TRANSFER_ID_ALPHABET[bytes[i] % TRANSFER_ID_ALPHABET.length];
  }
  return id;
}

/** D1 bağı hangi adla tanımlıysa (DB, D1, ...) onu bulur. */
function resolveDb(env) {
  if (!env) return null;
  if (env.DB && typeof env.DB.prepare === "function") return env.DB;
  for (const value of Object.values(env)) {
    if (value && typeof value.prepare === "function") return value;
  }
  return null;
}

let transferTableReady = false;

async function ensureTransferTable(db) {
  if (transferTableReady) return;
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS transfers (id TEXT PRIMARY KEY, payload TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)",
    )
    .run();
  transferTableReady = true;
}

async function handleTransfer(request, env) {
  const db = resolveDb(env);
  if (!db) {
    return jsonResponse({ error: "Aktarım bu Worker'da kapalı. Hızlı aktarım d1.codanime.net üzerinden yapılır." }, 404);
  }
  const url = new URL(request.url);
  const idParam = url.pathname.replace(/^\/transfer\/?/, "").trim();

  try {
    await ensureTransferTable(db);

    if (request.method === "POST" && !idParam) {
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: "Geçersiz gövde." }, 400);
      }
      const payload = typeof body?.payload === "string" ? body.payload : "";
      if (!payload) return jsonResponse({ error: "Veri yok." }, 400);
      if (payload.length > TRANSFER_MAX_BYTES) {
        return jsonResponse({ error: "Veri çok büyük. Yedek dosyasını kullan." }, 413);
      }

      const now = Date.now();
      let id = makeTransferId();
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const exists = await db
          .prepare("SELECT id FROM transfers WHERE id = ?")
          .bind(id)
          .first();
        if (!exists) break;
        id = makeTransferId();
      }
      await db
        .prepare("INSERT INTO transfers (id, payload, created_at, expires_at) VALUES (?, ?, ?, ?)")
        .bind(id, payload, now, now + TRANSFER_TTL_MS)
        .run();
      // Eski kayıtları fırsat buldukça temizle.
      await db.prepare("DELETE FROM transfers WHERE expires_at < ?").bind(now).run();

      return jsonResponse({
        id,
        expiresAt: now + TRANSFER_TTL_MS,
        ttlSeconds: Math.round(TRANSFER_TTL_MS / 1000),
      });
    }

    if (request.method === "GET" && idParam) {
      const id = idParam.toUpperCase();
      const now = Date.now();
      const row = await db
        .prepare("SELECT payload, expires_at FROM transfers WHERE id = ?")
        .bind(id)
        .first();
      if (!row) return jsonResponse({ error: "Kod bulunamadı veya süresi doldu." }, 404);
      if (Number(row.expires_at) < now) {
        await db.prepare("DELETE FROM transfers WHERE id = ?").bind(id).run();
        return jsonResponse({ error: "Kodun süresi doldu." }, 410);
      }
      // Tek kullanımlık: ilk indirmede silinir.
      await db.prepare("DELETE FROM transfers WHERE id = ?").bind(id).run();
      return jsonResponse({ payload: row.payload });
    }

    if (request.method === "DELETE" && idParam) {
      await db.prepare("DELETE FROM transfers WHERE id = ?").bind(idParam.toUpperCase()).run();
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ error: "Kullanım: POST /transfer veya GET /transfer/<KOD>" }, 400);
  } catch (error) {
    return jsonResponse({ error: `Aktarım hatası: ${error?.message || "bilinmeyen"}` }, 500);
  }
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

/* ------------------------------------------------------------------ */
/* 3) ORTAK İZLEME + SESLİ SOHBET (Durable Object)                    */
/* ------------------------------------------------------------------ */

const MAX_MESSAGES = 100;
const MESSAGE_MAX_LENGTH = 500;
const MEMBER_TTL_MS = 120_000;
const MAX_MEMBERS = 10;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function makeRoomCode() {
  let code = "";
  for (let index = 0; index < 6; index += 1) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

function serializeRoom(room) {
  const now = Date.now();
  const members = Object.entries(room.members)
    .filter(([, member]) => now - member.lastSeen <= MEMBER_TTL_MS)
    .map(([id, member]) => ({
      id,
      username: member.username,
      avatar: "",
      isHost: id === room.hostId,
      lastSeen: member.lastSeen,
      micOn: Boolean(member.micOn),
    }))
    .sort((a, b) => Number(b.isHost) - Number(a.isHost));
  return {
    code: room.code,
    hostId: room.hostId,
    hostName: room.members[room.hostId]?.username || "Oda sahibi",
    animeId: room.info.animeId || "",
    animeTitle: room.info.animeTitle || "",
    animeImage: room.info.animeImage || "",
    episodeId: room.info.episodeId || "",
    episodeNumber: room.info.episodeNumber || "",
    episodeLabel: room.info.episodeLabel || "",
    subOrDub: room.info.subOrDub || "sub",
    maxMembers: room.maxMembers,
    plan: "plus",
    playback: room.playback,
    members,
    messages: room.messages.slice(-MAX_MESSAGES),
    createdAt: room.createdAt,
  };
}

export class PartyRoom {
  constructor(state) {
    this.state = state;
    this.rooms = new Map();
    this.sockets = new Set();
    this.state.blockConcurrencyWhile(async () => {
      const stored = await this.state.storage.get("rooms");
      if (stored) this.rooms = new Map(Object.entries(stored));
    });
  }

  async persist() {
    const plain = {};
    for (const [code, room] of this.rooms) plain[code] = room;
    await this.state.storage.put("rooms", plain);
  }

  broadcast(code) {
    const room = this.rooms.get(code);
    if (!room) return;
    for (const socket of this.sockets) {
      if (!socket.attachment?.room || socket.attachment.room !== code) continue;
      const me = {
        id: socket.attachment.memberId,
        isHost: socket.attachment.memberId === room.hostId,
      };
      try {
        socket.send(JSON.stringify({ t: "state", room: serializeRoom(room), me }));
      } catch {
        /* kapanmış soket */
      }
    }
  }

  sendToMember(code, memberId, payload) {
    for (const socket of this.sockets) {
      if (!socket.attachment?.room || socket.attachment.room !== code) continue;
      if (socket.attachment.memberId !== memberId) continue;
      try {
        socket.send(JSON.stringify(payload));
      } catch {
        /* yoksay */
      }
    }
  }

  async handleMessage(socket, raw) {
    let message;
    try {
      message = JSON.parse(raw);
    } catch {
      return;
    }
    const rid = message.rid;
    const member = message.me || {};
    const memberId = String(member.id || "");
    const username = String(member.username || "İzleyici").slice(0, 24);
    const info = message.info || {};
    const fail = (text) => {
      try {
        socket.send(JSON.stringify({ t: "error", rid, error: text }));
      } catch {
        /* yoksay */
      }
    };

    if (!memberId) return fail("Kimlik yok.");

    if (message.t === "create") {
      let code = makeRoomCode();
      while (this.rooms.has(code)) code = makeRoomCode();
      const maxMembers = Math.min(MAX_MEMBERS, Math.max(2, Number(message.maxMembers) || MAX_MEMBERS));
      const room = {
        code,
        hostId: memberId,
        info,
        maxMembers,
        playback: { playing: false, position: 0, rate: 1, updatedAt: Date.now() },
        members: {
          [memberId]: { username, lastSeen: Date.now(), micOn: false },
        },
        messages: [],
        createdAt: Date.now(),
      };
      this.rooms.set(code, room);
      socket.attachment = { room: code, memberId };
      await this.persist();
      socket.send(
        JSON.stringify({
          t: "state",
          rid,
          room: serializeRoom(room),
          me: { id: memberId, isHost: true },
        }),
      );
      return;
    }

    const code = String(message.room || socket.attachment?.room || "");
    const room = this.rooms.get(code);
    if (!room) return fail("Oda bulunamadı veya kapatıldı.");
    socket.attachment = { room: code, memberId };

    if (message.t === "join") {
      const active = Object.keys(room.members).filter(
        (id) => Date.now() - room.members[id].lastSeen <= MEMBER_TTL_MS,
      );
      if (!room.members[memberId] && active.length >= room.maxMembers) {
        return fail("Oda dolu (en fazla 10 kişi).");
      }
      room.members[memberId] = {
        username,
        lastSeen: Date.now(),
        micOn: Boolean(room.members[memberId]?.micOn),
      };
      if (memberId === room.hostId && info.episodeId) room.info = info;
      await this.persist();
      this.broadcast(code);
      return;
    }

    if (message.t === "heartbeat") {
      if (!room.members[memberId]) return fail("Oda üyesi değilsin.");
      room.members[memberId].lastSeen = Date.now();
      room.members[memberId].micOn = Boolean(message.micOn);
      if (memberId === room.hostId) {
        room.playback = {
          playing: Boolean(message.playing),
          position: Number(message.position) || 0,
          rate: Number(message.rate) || 1,
          updatedAt: Date.now(),
        };
      }
      this.broadcast(code);
      return;
    }

    // Sesli sohbet sinyalleşmesi: WebRTC teklif/cevap/ICE iletimi.
    // Ses trafiği sunucudan geçmez; doğrudan cihazlar arasında akar.
    if (message.t === "signal") {
      if (!room.members[memberId]) return fail("Oda üyesi değilsin.");
      const target = String(message.target || "");
      if (!target || target === memberId) return;
      this.sendToMember(code, target, {
        t: "signal",
        from: memberId,
        data: message.data,
      });
      return;
    }

    if (message.t === "say") {
      if (!room.members[memberId]) return fail("Oda üyesi değilsin.");
      const text = String(message.text || "").trim().slice(0, MESSAGE_MAX_LENGTH);
      if (!text) return;
      room.messages.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        userId: memberId,
        username,
        avatar: "",
        text,
        at: Date.now(),
      });
      if (room.messages.length > MAX_MESSAGES) room.messages = room.messages.slice(-MAX_MESSAGES);
      await this.persist();
      this.broadcast(code);
      return;
    }

    if (message.t === "leave") {
      delete room.members[memberId];
      if (memberId === room.hostId) {
        this.rooms.delete(code);
        this.broadcastClosed(code);
      } else {
        this.broadcast(code);
      }
      await this.persist();
      return;
    }

    if (message.t === "close") {
      if (memberId !== room.hostId) return fail("Yalnızca oda sahibi kapatabilir.");
      this.rooms.delete(code);
      this.broadcastClosed(code);
      await this.persist();
      return;
    }
  }

  broadcastClosed(code) {
    for (const socket of this.sockets) {
      if (!socket.attachment?.room || socket.attachment.room !== code) continue;
      try {
        socket.send(JSON.stringify({ t: "error", error: "Oda kapatıldı." }));
      } catch {
        /* yoksay */
      }
    }
  }

  async fetch(request) {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("CodAnime ortak izleme sunucusu", { status: 200, headers: CORS_HEADERS });
    }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    this.sockets.add(server);

    server.addEventListener("message", (event) => {
      void this.handleMessage(server, event.data);
    });
    const drop = () => {
      this.sockets.delete(server);
      const attachment = server.attachment;
      if (!attachment?.room) return;
      const room = this.rooms.get(attachment.room);
      if (!room) return;
      if (room.members[attachment.memberId]) {
        delete room.members[attachment.memberId];
        if (attachment.memberId === room.hostId) {
          this.rooms.delete(attachment.room);
          this.broadcastClosed(attachment.room);
        } else {
          this.broadcast(attachment.room);
        }
        void this.persist();
      }
    };
    server.addEventListener("close", drop);
    server.addEventListener("error", drop);

    return new Response(null, { status: 101, webSocket: client });
  }
}

/* ------------------------------------------------------------------ */
/* ANA YÖNLENDİRİCİ                                                   */
/* ------------------------------------------------------------------ */

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (url.pathname === "/health") {
      const features = ["proxy", "party", "voice-signal"];
      const db = resolveDb(env);
      if (db) features.push("transfer");
      return jsonResponse({
        ok: true,
        features,
        d1: Boolean(db),
        party: Boolean(env.PARTY_ROOM),
      });
    }

    if (url.pathname === "/transfer" || url.pathname.startsWith("/transfer/")) {
      return handleTransfer(request, env);
    }

    if (url.pathname === "/room") {
      if (!env.PARTY_ROOM) {
        return new Response("PARTY_ROOM Durable Object bağı tanımlı değil.", { status: 500 });
      }
      const id = env.PARTY_ROOM.idFromName("global");
      return env.PARTY_ROOM.get(id).fetch(request);
    }

    if (url.pathname === "/" || url.pathname === "/proxy") {
      if (request.method !== "GET") {
        return new Response("Method not allowed", { status: 405, headers: CORS_HEADERS });
      }
      return handleProxy(request, ctx);
    }

    // HLS manifestleri /proxy?url=... biçiminde gelir; diğer yardımcı yollar da
    // aynı proxy işleyicisine düşer (ör. /hls?url=...).
    if (url.searchParams.has("url")) {
      if (request.method !== "GET") {
        return new Response("Method not allowed", { status: 405, headers: CORS_HEADERS });
      }
      return handleProxy(request, ctx);
    }

    const endpoints = {
      proxy: "/proxy?url=<m3u8>",
      party: "wss://<bu-adres>/room",
      health: "/health",
    };
    if (resolveDb(env)) endpoints.transfer = "POST /transfer, GET /transfer/<KOD>";
    return jsonResponse({ ok: true, endpoints }, 200);
  },
};
