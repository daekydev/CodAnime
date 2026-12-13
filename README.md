# CodAnime

CodAnime, Türkçe anime izleme uygulamasıdır. Reklamsız, hızlı ve modern bir oynatıcı sunar. Site sürümü tanıtım içindir; bölümler uygulamada izlenir.

**Sürüm:** 1.0.1

## Özellikler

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
- Ortak izleme (WebSocket ile senkron oynatma)
- Cihazlar arası yedek ve aktarım kodu
- Çevrim dışı önbellek (son izlenen bölümler)
- Android, iOS, Windows, macOS ve Linux desteği
- Üstelik tamamı doğrudan cihazının içinde çalışıyor kapanma sorunu olmadan istediğin yerde dilediğin kadar izle
- 5000+ Türkçe altyazılı anime 80000+ 4K kalite böl8m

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

iOS için IPA dosyası sağlanır. Kurulum için TestFlight veya imzalı IPA yükleme yöntemi gerekir.

## İlk açılış

1. Uygulamayı açın.
2. Takip etmek istediğiniz animeleri ekleyin.
3. Bir bölüm açın; video uygulama içinde oynatılır.

## Sorun giderme

- **Video açılmıyor:** İnternet bağlantısını kontrol edin. Gerekirse ayarlardan önbelleği temizleyin.
- **Uygulama açılmıyor:** Cihazınızın mimarisine uygun APK'yı seçtiğinizden emin olun.
- **Güncelleme kurulmuyor:** Aynı imzalı sürüm gereklidir. Farklı kaynaktan indirilen APK'lar birbirinin üzerine kurulamaz.

## Bağlantılar

- Web sitesi: https://codanime.net
- Uygulama bağlantısı örneği: `codanime://watch?anime=195604&ep=1`

