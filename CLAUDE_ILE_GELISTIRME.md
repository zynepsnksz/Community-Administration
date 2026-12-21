# Claude ile Geliştirme Süreci

Bu site, HSD Hitit kulübünün iç yönetim ihtiyaçları için **Zeynep Öksüz** tarafından,
yapay zekâ asistanı **Claude** (Anthropic) ile birlikte geliştirildi.

Fikir, kapsam, kurallar ve her kararı ben verdim; kodun büyük kısmını bu isteklere göre
Claude yazdı. Her adımı sitede deneyip geri bildirim verdim, beğenmediğim yerleri
değiştirttim, canlıya ne zaman ve neyin çıkacağına ben karar verdim.
Bu dosya, sürecin nasıl ilerlediğini ve Claude'a verdiğim istekleri (prompt'ları) özetler.

## Nasıl çalıştık

1. Önce [PLAN.md](PLAN.md) dosyasını yazdım: sitenin amacı, kullanıcı rolleri, komiteler,
   teknoloji (Next.js + Supabase + Vercel) ve "her şey ücretsiz katmanda kalsın,
   her yıl yeni elçiye devredilebilsin" gibi temel kurallar.
2. Her yeni özellik için Claude'a Türkçe, kısa bir istek yazdım.
3. Claude kodu ve gerekli veritabanı migration'ını yazdı, testleri (`npm test`),
   tip kontrolünü, lint'i ve build'i çalıştırdı.
4. Değişikliği kendi bilgisayarımda denedim, düzeltme isteklerimi ilettim.
5. Onay verdiğimde migration canlı veritabanına uygulandı ve kod `main` dalına push'landı;
   Vercel siteyi otomatik güncelledi.

## Verdiğim istekler (özet)

İstekleri kendi cümlelerimin özeti olarak, yaklaşık sırasıyla aşağıya yazdım.

### Temel yapı ve giriş

- "Planı oku, Next.js + Supabase ile kulübün iç yönetim sitesini kur."
- "Giriş e-posta ve şifreyle olsun; sadece davet listesindeki kişiler hesap açabilsin."
- "Herkes kayıt olabilsin ama hesabı yönetim onaylamadan giremesin. Davet linkiyle
  gelen kişi doğrudan kendi komitesine eklensin."
- "Elçi yardımcısı da üye işlerini (davet, onay, rol, komite, pasife alma) yapabilsin."
- "Bir üyenin komitesini değiştirirken diğer komitelerden çıkarma seçeneği olsun."

### YouTube, Medium ve Raporlar

- "YouTube sayfası: konuk önerileri üstte, yapılan yayınlar altta, kapak fotoğraflı kartlar."
- "Her YouTube / Medium / rapor kaydının başlığı tıklanabilir link olsun, eklerken
  link kutusu ve açıklama olsun."
- "Medium sayfası YouTube gibi olsun: yazı ekle, süreçteki yazılar, en çok yazanlar
  podyumu (1-2-3) ve yayınlanan yazılarımız."
- "Medium yazı akışı: boşta → komite üyesi editör olur → yayına sadece elçi ve
  Medium komite başkanı alır."
- "Medium görselini otomatik getir, görseli olmayanlarda HSD kapağı çıksın."
- "Listelerde son 10 kayıt görünsün, altta 'Hepsini gör' olsun."
- "Raporlar Drive linki olarak eklensin; elçi her komite için, başkan kendi komitesi
  için rapor ekleyebilsin. Elçi ve yardımcısı 'Genel rapor' da ekleyebilsin."

### Komite sayfaları

- "PR ve Teknik komite sayfalarını ekle: görev atama, durum (Atandı / Başlatıldı /
  Tamamlandı), yorumlar, GitHub linki."
- "Teknik sayfası sekmeli değil alt alta bölümler olsun; mentor ve proje önerileri tek
  'Öneriler' listesinde birleşsin."
- "Sosyal Medya komitesi: onaylanan etkinliklerden ve yayınlanan Medium yazılarından
  otomatik görev, tasarım istekleri, LinkedIn / Instagram paylaşıldı işaretleri,
  şablonlar sayfası ve Top 3 sıralaması."
- "Organizasyon & Sponsorluk komitesi: etkinlik hazırlık kartları (mekân, afiş linki,
  form, sponsor) ve sponsor takibi. Kenar çubuğunda tek 'Organizasyon' olsun,
  Sponsorluk alt sayfa olsun."
- "Etkinlik kartında Organizasyon sadece kendi alanlarını düzenlesin; afiş, paylaşım ve
  PR duyurusu ilgili komitelerden salt okunur gelsin. Online etkinlikte mekân olmasın."
- "Bir göreve birden fazla kişi atanabilsin, herkesin kendi parçası ve tik'i olsun."

### Dashboard, takvim ve bildirimler

- "Dashboard'da takvim ve notlar olsun; etkinlik önerilsin, yönetim onaylasın."
- "Takvim renkleri etkinlik türüne göre olsun: onay bekleyen sarı, yüz yüze yeşil,
  YouTube kırmızı, online mavi; geçmiş günler daha koyu."
- "Takvimde etkinlik saati görünsün; yüz yüze etkinlikte mekân, online'da tıklanabilir link."
- "Bildirimler sayfası ve okunmamış rozeti olsun, birine not bırakılabilsin."
- "Yönetim tüm üyelere ya da bir komiteye toplu not gönderebilsin."

### Görünüm ve yetkiler

- "Siteyi Huawei kırmızısıyla renklendir."
- "Sitedeki gereksiz açıklama cümlelerini kaldır."
- "Normal üye sadece Dashboard, Bildirimler, YouTube, Medium ve kendi komitesinin
  sayfasını görsün."
- "Telefonda da düzgün görünsün."

### Sanal hayvan ve puanlar

- "Kenar çubuğunda üyelerin sahiplenebileceği sanal bir hayvan olsun."
- "Puanlar sitedeki işlerden hesaplansın: biten görev, yayınlanan Medium yazısı,
  gerçekleşen YouTube konuğu, onaylanan etkinlik ve teşekkür puanı. Editörlük puanı olmasın."
- "Puanla açılan aksesuarlar ve ayın ilk 3'üne özel sezonluk aksesuarlar olsun;
  gardırop deneme kabini gibi çalışsın."
- "Kanarya ve baykuş türlerini de ekle."

### Güvenlik

- "Her özellikten sonra siteyi güvenlik açısından denetle: yetki atlatma, RLS
  boşlukları, IDOR, injection, gizli anahtar sızıntısı, davet/kayıt akışı.
  Bulguları raporla, ciddi olanları kapat."
- Sonuç: [SECURITY.md](SECURITY.md) kontrol listesi ve her tablo/fonksiyon/sayfayı
  otomatik kontrol eden `tests/security.test.mjs`.

### Yayına alma

- "Siteyi Vercel'e (ücretsiz) ve ayrı bir canlı Supabase projesine taşı."
- Canlı site: <https://hsdhitit.vercel.app>

## Notlar

- Veritabanı değişiklikleri `supabase/migrations/` altında numaralı dosyalardır;
  canlıda uygulanmış bir dosya değiştirilmez, her değişiklik yeni bir dosyadır.
- Claude'un yazdığı her şey testlerden geçirildi ve benim onayımla yayına alındı.
  Kodun sorumluluğu ve bakımı kulüpte.

---

## English summary

This internal management site for the HSD Hitit club was built by **Zeynep Öksüz**
with the help of **Claude**, Anthropic's AI assistant. I wrote the plan, made every
product decision and reviewed each change; Claude wrote most of the code from my
requests (in Turkish), ran the tests and builds, and I approved what went live.
Main requests covered: invite/approval sign-up, YouTube, Medium and reports pages,
committee pages (PR, Technical, Social Media, Organisation & Sponsorship), dashboard
calendar and notifications, the red Huawei theme, member visibility rules, virtual
pets with a points system, and a recurring security audit.
