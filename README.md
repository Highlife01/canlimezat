# CanlıMezat

Türkiye odaklı, mobil öncelikli canlı mezat MVP kaynak kodu. Next.js + React, Firebase Authentication, ayrı Cloud Firestore veritabanı, Cloud Run sunucusu, Firebase Hosting ve isteğe bağlı LiveKit. Gerçek kullanıcı verisi, sahte satış ve demo ilan yoktur.

## Yapılandırma ve sınırlar

- Firebase proje: `karacateknik-b202f`; Hosting: `canlimezat`; Firestore: **named database `canlimezat`**. Varsayılan Firestore'a kurallar dağıtmayın. Mevcut Firebase Auth projesi ile hesaplar ortaktır, uygulama profilleri ve roller ayrı DB'dedir. Tam kimlik izolasyonu gerekirse ayrı Firebase projesi veya Identity Platform tenant gerekir.
- Ürün oluşturma, alıcı kayıt/giriş, satıcı onayı, açık artırma, hemen al, teklif geçmişi, kapanış, kazanan siparişi, özel/kişisel/sipariş notu, yorum, takip, favori, responsive arayüz ve PWA kaynak kodu dahildir.
- Video için LiveKit hesabı ve API sırları gerekir. Videolu yayın yokken ürün görseli gösterilir. Canlı video kontrolü, iOS/Android cihaz testi, yayın kopması otomatik duraklatma ve yüksek yük testi yapılmalıdır. Video oturumu ile mezat süresi ayrı yönetilir.
- Ödemeler **awaiting_payment** olarak kalır. Gerçek ödeme, ödeme doğrulaması, komisyon/hakediş, kargo, teminat, iade, ödeme sağlayıcı webhook, kayıtlı yayın, moderasyon, dinamik kategori yönetimi, otomatik teklif, zamanlı mezat planlama, App Check, push bildirimleri, native uygulama, AI, e-posta doğrulama ve gelişmiş anti-fraud henüz tamamlanmış değildir. Canlı ticari kullanımdan önce eklenmesi gereken modüllerdir.
- Özel veriler yalnız sunucu API'leri ile erişilir. İstemcide uygulama verisi kalıcı depolanmaz. Oturum HttpOnly `__session` cookie; Firestore listener memory cache; PWA cache yalnız statik dosyalar. Üçüncü taraf SDK'ların davranışı tarayıcı testleriyle ayrıca doğrulanmalıdır.
- Node.js 22, npm, Firebase CLI, gcloud CLI gerekir. Google Cloud faturalandırması/Blaze, Firestore named DB, Cloud Run ve Cloud Build etkin olmalıdır. Maliyet oluşabilir.

## 1. Firebase Console

1. https://console.firebase.google.com/project/karacateknik-b202f/overview sayfasını açın.
2. Firestore Database içinde `canlimezat` kimlikli yeni **Native mode** veritabanı oluşturun. Bölgeyi uygulama servisiyle uyumlu seçin (ör. europe-west1 destekleniyorsa). Aynı isimde veritabanı varsa önce sahipliğini kontrol edin.
3. Authentication → Sign-in method → Email/Password açın (proje geneli ayar; başka uygulamalara etkisini değerlendirin).
4. Project settings → Your apps → CanlıMezat web uygulaması ekleyin veya mevcut web uygulamasını kullanın. Firebase public web API key ve app ID alın. Özel servis anahtarlarını GitHub'a yüklemeyin.
5. Local geliştirme için `gcloud auth application-default login` (uygun yetkili kullanıcı) veya güvenli servis hesabı kimlik bilgisi kullanın.

## 2. Yerelde çalıştırma

```bash
npm install
cp .env.example .env.local
# .env.local içine Firebase web API key ve app ID yazın.
# ADC yoksa GOOGLE_APPLICATION_CREDENTIALS değerini yerel anahtar dosyasına ayarlayın.
npm test
npm run check
npm run dev
```

`http://localhost:3000` adresini açın. İlk kullanıcıyı kaydedin, ardından yetkili yerel ortamda `npm run seed -- admin@example.com` komutu ile o kullanıcıya sadece CanlıMezat DB'sinde yönetici rolü verin. Admin panelinden satıcı başvurularını onaylayın. Satıcı, Yayın stüdyosu'nda ürün taslağı oluşturup başlatabilir.

## 3. Firestore kuralları ve indeksler

```bash
npm install -g firebase-tools
firebase login
firebase deploy --only firestore --project karacateknik-b202f
```

**Bu depodaki firebase.json yalnız `canlimezat` named DB'yi tanımlar.** İndekslerin oluşturulmasını bekleyin; diğer DB ve Hosting sitelerine deploy etmeyin. `storage.rules` ve `database.rules.json` taslakları dağıtıma dahil değildir; mevcut proje kurallarını değiştirmeyin. Firestore `rateLimits.expiresAt` alanı için TTL isteğe bağlı yapılandırılabilir; önce named DB'yi seçin.

## 4. Cloud Run sunucusu ve Firebase Hosting

Hosting tek başına sunucu tarafı mezat motorunu çalıştırmaz. Cloud Run gereklidir. İsteğe bağlı özel bir servis hesabına yalnız gerekli IAM izinlerini verin: Firestore okuma/yazma, Firebase Auth kullanıcı/oturum işlemleri ve ilgili Secret Manager sırlarına erişim. Proje sahibi rolü kullanmayın. Named DB için IAM kapsamını mümkün olduğunca daraltın.

```bash
gcloud config set project karacateknik-b202f
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com cloudscheduler.googleapis.com
# Aşağıdaki yer tutucuları gerçek değerlerle değiştirin.
gcloud run deploy canlimezat-web --source . --region europe-west1 --allow-unauthenticated \
  --service-account CANLIMEZAT_SERVICE_ACCOUNT_EMAIL \
  --set-env-vars FIREBASE_PROJECT_ID=karacateknik-b202f,FIRESTORE_DATABASE_ID=canlimezat,APP_ORIGIN=https://canlimezat.web.app,FIREBASE_WEB_API_KEY=PUBLIC_WEB_KEY,FIREBASE_WEB_APP_ID=WEB_APP_ID
firebase deploy --only hosting:canlimezat --project karacateknik-b202f
```

Sunucu adresi: https://canlimezat.web.app. `APP_ORIGIN` kanonik adres ile birebir aynı olmalıdır. Başka domaine geçilirse Cloud Run env ve Firebase Auth authorized domains ayarlarını güncelleyin. Firebase Hosting'in `__session` çerezi üzerinden oturum çalışır. Doğrudan Cloud Run URL'sinden oturum açmayın. Oturum endpointleri Origin denetimi yapar.

## 5. LiveKit ve otomatik mezat kapanışı

LiveKit Cloud projesi açın. `LIVEKIT_URL` (wss://...), `LIVEKIT_API_KEY` ve `LIVEKIT_API_SECRET` değerlerini Cloud Run'a ekleyin. Özellikle sırları Secret Manager'dan bağlayın; GitHub'a koymayın. Satıcı kamera/mikrofon izni verdikten sonra yayın başlar. İzleyici aktif kartta yayına otomatik katılmayı dener. Ses için etkileşim gerekebilir.

`CRON_SECRET` için rastgele güçlü bir değer üretin ve Secret Manager üzerinden Cloud Run'a bağlayın. Cloud Scheduler ile **dakikada bir** POST `https://canlimezat.web.app/api/maintenance` çağırın. `Authorization: Bearer <CRON_SECRET>` başlığı gerekir. Tekrar gelen kapanış çağrıları transaction ile aynı mezat için ikinci sipariş oluşturmaz. Mezat bittiği anda teklif reddedilir; kazanan siparişin oluşması periyodik görev nedeniyle gecikebilir. Daha hassas kapanış için Cloud Tasks ayrıca geliştirilmeli. Scheduler yoksa satıcı süresi dolmuş mezatı stüdyodan kapatabilir.

## 6. GitHub

Depo: https://github.com/Highlife01/canlimezat. Boş bir depoda bu klasörde:

```bash
git init -b main
git add .
git commit -m "Initial CanliMezat MVP"
git remote add origin https://github.com/Highlife01/canlimezat.git
git push -u origin main
```

Depo sonradan dolmuşsa önce clone/merge ve çakışmaları kontrol edin. Force-push yapmayın. `.env.local`, anahtar dosyaları ve gerçek müşteri bilgilerini commit etmeyin. Açık depo olduğunu unutmayın.

## 7. Testler ve yayın kontrol listesi

`npm test` saf mezat kuralları birim testlerini çalıştırır. `npm run check` uygulama kaynak kodunu yasak depolama çağrıları açısından tarar. Bunlar gerçek Firebase/LiveKit entegrasyon testlerinin yerini tutmaz. Paket kurulumu, production build, uçtan uca cihaz ve entegrasyon testleri bu teslimatta doğrulanmadı; kendi ortamınızda `npm run build` yapın. Gerçek satışı açmadan eş zamanlı teklif, kapanış, oturum/CSRF, üçüncü taraf SDK depolaması, rate limit, spam/şüpheli hesaplar, video kopması, veritabanı kuralları, indeksler, güvenlik, yasal ve ödeme gereksinimlerini test edin.
