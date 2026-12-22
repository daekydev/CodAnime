# CodAnime

CodAnime, Türkçe anime izleme uygulamasıdır. Reklamsız, hızlı ve modern bir oynatıcı sunar. Site sürümü tanıtım içindir; bölümler uygulamada izlenir.

**Sürüm:** 1.0.4

## Özellikler

- **En iyi özelliği uygulamada tamamen anonim olmanız konuyu biraz açalım:**
- Hiçbir hesap gerektirmez
- Abonelik ücreti yok
- Çalışan tüm özellikler hiçbir logger/takip kodu barındırmadan yerel olarak cihazınızda çalışır dilerseniz kendi güvendiğiniz Antivirüs tarzı programlara taratma yapabilirsiniz.
- aşağıda ise uygulama içi özellikler bulunuyor dilerseniz okuyun keyfinize kalmış

- Reklamsız ve kesintisiz izleme
- 4K Upscale 60/90/120/144 FPS FRAME GEN Teknolojisi ile yeni nesil bir video deneyimi
- HLS video oynatıcı, kalite seçimi ve otomatik bölüm geçişi
- Altyazı ve ses seçimi
- Video/renk filtreleri
- Ses filtreleri(canlı ekolayzer)
- İntro/Outro atlaması (auto-skip)
- Takip listesi ve son yayınlanan bölümler bildirimi
- İzleme geçmişi ve "izlemeye devam et"
- Listeler: oluşturma, düzenleme, içe/dışa aktarma
- Anime sayfasından paylaşım kartı ve `codanime://` bağlantısı
- Ortak izleme (Proxy kurulumu gerektirir kurulum aşağıda)
- Cihazlar arası dilediğiniz gibi verilerinizi kolayca uçtan uca şifreleme ile aktarın(listeleriniz izleme geçmişiniz vb.)
- Çevrim dışı önbellek (son izlenen bölümler)
- Android, IOS, Windows, macOS ve Linux desteği
- Üstelik tamamı doğrudan cihazının içinde çalışıyor kapanma sorunu olmadan istediğin yerde dilediğin kadar izle
- 5000+ Türkçe altyazılı anime 80000+ 4K kalitede bölüm

## Kurulum

### Android

APK dosyaları sürüm sayfasında (Releases) bulunur. Telefonunuzun işlemcisine uygun dosyayı seçin:

| Dosya | Kimler için | Açıklama |
| --- | --- | --- |
| `CodAnime_1.0.1_arm64-v8a.apk` | Çoğu modern telefon (2016 ve sonrası) | 64-bit ARM, önerilen sürüm |
| `CodAnime_1.0.1_armeabi-v7a.apk` | Eski 32-bit telefonlar | Eski cihazlar için |
| `CodAnime_1.0.1_x86_64.apk` | Emülatörler ve bazı Chromebook'lar | x86 64-bit |
| `CodAnime_1.0.1_universal.apk` | Emin değilseniz | Tüm mimarileri içerir, daha büyüktür |

Hangi mimariyi kullandığınızı bilmiyorsanız önce `arm64-v8a` deneyin; açılmazsa `universal` sürümünü kurun.

**Dirty install (güncelleme):** 1.0.1 sürümü 1.0.0 üzerine doğrudan kurulabilir. Eski uygulamayı silmenize gerek yoktur. Android aynı imza ile kuruluma izin verir; veriler korunur.

### Windows / macOS / Linux

Masaüstü kurulum dosyaları sürüm sayfasındadır. İşletim sisteminize uygun olanı indirin ve çalıştırın.

### iOS

iOS için sağlanan IPA dosyası **imzasızdır** (unsigned). Apple Developer hesabı olmadan da kurulabilir; ancak kurulum için aşağıdaki yöntemlerden biri gerekir. Paket kimliği: `net.codanime.app`. Kurulum sonrası uygulama 7 gün içinde yeniden imzalanmalıdır (ücretsiz Apple ID ile).

#### Yöntem 1 — Sideloadly (Windows / macOS, en kolay)

1. Bilgisayarınıza [Sideloadly](https://sideloadly.io) indirin ve kurun.
2. iPhone'u USB ile bilgisayara bağlayın; iTunes/Finder'ın cihazı görmesini sağlayın.
3. Sideloadly'yi açın, IPA dosyasını sürükleyip bırakın.
4. Apple ID'nizi girin (ücretsiz hesap yeterlidir). Apple ID iki faktörlü doğrulama isteyebilir.
5. "Start" düğmesine basın; uygulama cihaza kurulur.
6. iPhone'da **Ayarlar → Genel → VPN ve Cihaz Yönetimi** (veya "Cihaz Yönetimi") bölümüne gidin, Apple ID'nizi güvenilir olarak işaretleyin.
7. 7 gün sonra uygulama açılmaz; aynı IPA'yı aynı Apple ID ile yeniden Sideloadly'den kurun (veriler korunur).

#### Yöntem 2 — AltStore / AltServer (Mac veya Windows)

1. [AltServer](https://altstore.io) indirin ve bilgisayara kurun.
2. AltStore uygulamasını iPhone'a yükleyin (AltServer menüsünden "Install AltStore").
3. IPA dosyasını AirDrop veya iCloud ile telefona gönderin.
4. AltStore uygulamasında "+" düğmesine dokunun ve IPA'yı seçin.
5. Apple ID ile giriş yapın; kurulum tamamlanır.
6. Uygulamayı 7 günde bir AltStore içinden "Refresh All" ile yenileyin (aynı Wi-Fi'da AltServer açık olmalıdır).

#### Yöntem 3 — TrollStore (iOS 14 – 16.6.1 / 17.0, kalıcı imza)

1. Cihazınızın iOS sürümü TrollStore tarafından destekleniyorsa TrollStore'u kurun.
2. IPA dosyasını TrollStore ile açın; uygulama kalıcı olarak imzalanır, 7 günlük yenileme gerekmez.

#### Yöntem 4 — ESign / GBox / Scarlet (cihaz üzerinde)

1. ESign/GBox/Scarlet gibi bir imzalama uygulamasını kurun.
2. IPA dosyasını uygulamaya içe aktarın.
3. Bir sertifika (ücretsiz veya ücretli) seçip imzalayın, ardından "Install" ile kurun.

**Not:** Ücretsiz Apple ID ile imzalanan uygulamalar 7 günde bir yenilenmelidir. Ücretli Apple Developer hesabı (99 USD/yıl) ile 1 yıl geçerli imza yapılabilir. İmzasız IPA doğrudan App Store'a yüklenemez; App Store yayını için Apple Developer hesabı ve imzalı build gerekir.

## Sorun giderme

- **Video açılmıyor:** İnternet bağlantısını kontrol edin. Gerekirse ayarlardan önbelleği temizleyin.
- **Uygulama açılmıyor:** Cihazınızın mimarisine uygun APK'yı seçtiğinizden emin olun.
- **Güncelleme kurulmuyor:** Aynı imzalı sürüm gereklidir. Farklı kaynaktan indirilen APK'lar birbirinin üzerine kurulamaz.
- **Harici bir sorun:** issues yazan kısımdan bize sorunlarınızı iletebilirsiniz.

## Proxy kurulum
- Öncelikle [Cloudflare](https://cloudflare.com) adresine google veya harici bir şekilde giriş yapın daha sonda aşağıdaki butona basın
[![Cloudflare kurulum](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/daekydev/codanime)

- Adımlarda ilerleyin tamamen bittiğinde sağ üstte görünen x.workers.dev isimli bağlantıyı kopyalayın

- daha sonra uygulamaya girin

## Uygulamada etkinleştirme
CodAnime'de Ayarlar sayfasını aç.
Video proxy (takılma önleme) bölümüne git.
Video çok mu donuyor? Proxy kullan anahtarını aç.
Worker adresini yapıştır, örneğin: https://worker-proxy.senin-alt-alanin.workers.dev
Ayar hemen geçerli olur; sonraki video istekleri bu Worker üzerinden gider.
Anahtar kapalıysa veya adres boşsa uygulama proxy kullanmaz ve normal (doğrudan) oynatmaya döner.

## Bağlantılar

- Web sitesi: https://codanime.net
- Uygulama bağlantısı örneği: `codanime://watch?anime=195604&ep=1`
- Instagram sayfası: https://instagram.com/codanimenet

