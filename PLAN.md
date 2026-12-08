# HSD Hitit Kulüp Yönetim Sitesi — 1. Aşama Planı

Bu dosya, kulübün yönetim sitesinin 1. aşamasını tanımlar. Kod yazmadan önce tamamını oku. Belirsiz bir nokta varsa varsayım yapmadan önce sor.

## Bağlam

- HSD Hitit kulübü için iç yönetim sitesi. Herkese açık bir tanıtım sitesi değil.
- En fazla ~50 kullanıcı. Uzun yıllar kullanılacak ve her yıl yönetim değişecek. Bu yüzden basit, bakımı kolay ve devredilebilir olmalı.
- Tüm dış onaylar HSD Türkiye'den gelir. HSD Türkiye sistemin dışındadır. Onay adımları sitede elle işaretlenir.
- Arayüz dili Türkçe. Kod, tablo ve alan adları İngilizce/ASCII olsun.

## Teknoloji

- Next.js (App Router, TypeScript) + Tailwind
- Supabase: Postgres, Auth, Row Level Security
- Vercel'de barındırma
- Tüm servis hesapları kulübün ortak Google hesabıyla açılır, kişisel hesapla açılmaz.
- Ücretsiz katmanların dışına çıkılmaz. Dosyalar Google Drive'da tutulur ve sitede link olarak saklanır. Tek istisna YouTube yayınlarının kapak fotoğrafları: Supabase Storage'daki herkese açık "covers" klasöründe, JPG/PNG/WEBP, en fazla 2 MB (migration 0011).

## Genişletilebilirlik ilkeleri

Site yıllarca kullanılacak ve her yıl yeni elçiye devredilecek. Komiteler, üyeler ve süreçler değişecek, sonradan yeni ihtiyaçlar çıkacak. Amaç: **yeni bir şey eklemek mevcut kodu değiştirmeyi gerektirmesin.** Ama abartmadan: sadece sık değişecek şeyler veri ya da yapılandırma olur, geri kalanı düz ve okunur kod kalır.

1. **Komiteler veridir.** Elçi yönetim sayfasından komite ekler, adını değiştirir, arşivler. Komite silinmez, arşivlenir; geçmiş kayıtları durur. Kendine özel akışı olmayan bir komite, ortak şablonla (görevler, arşiv linkleri, üyeler) hemen çalışır.
2. **Üyelik veridir.** Kişi komiteye eklenir ya da çıkarılır, rolü değişir; hepsi yönetim sayfasından yapılır ve işlem geçmişine yazılır. Kullanıcı hiçbir zaman silinmez, pasife alınır.
3. **Durumlar ve geçişler tek yerde.** Her komite akışının durumları, Türkçe etiketleri, izin verilen geçişleri ve geçişi kimin yapabileceği tek bir yapılandırma dosyasında durur (`src/workflows/<komite>.ts`). Arayüz bu dosyayı okur. Veritabanındaki kontrol de bu dosyadan üretilir, elle ikinci bir kopya yazılmaz.
4. **Yetkiler bir tablodur.** `can()` ve `requiresApproval()` içinde komiteye özel `if` dalları birikmez. İşlemler veritabanındaki `permission_actions` tablosunda (Türkçe açıklamasıyla), kimin yapabileceği `permission_rules` tablosunda durur (işlem → rol, onay gerekir mi). Yeni yetki, bu tablolara satır ekleyen bir migration'dır. Hem uygulama (`src/lib/permissions.ts`) hem veritabanı (`permission_mode()`) aynı tabloyu okur; testler ikisinin her kullanıcı, işlem ve komite için aynı sonucu verdiğini kontrol eder. Yönetim sayfasındaki "Yetkiler" sekmesi tabloyu okunur şekilde gösterir.
5. **Enum yerine metin.** Roller ve durumlar veritabanında `text` + `check` kuralı olarak tutulur, Postgres `enum` kullanılmaz. Bir değeri eklemek, kaldırmak ya da yeniden adlandırmak tek bir migration ile yapılır.
6. **Migration'lar sadece eklenir.** Canlıda uygulanmış bir migration dosyası asla değiştirilmez; her değişiklik yeni bir numaralı dosyadır. Böylece geliştirme ve canlı veritabanı hep aynı sırayla aynı hale gelir.
7. **Abartma.** Tüm komiteler için tek bir genel "kayıt" tablosu ya da genel bir iş akışı motoru yapılmaz. Her komitenin kendi tabloları olur, ortak olan arayüz şablonu ve yapılandırma biçimidir.

## Giriş ve hesaplar

- Giriş: Supabase e-posta + şifre. Google girişi yok.
- Kayıt: herkes siteden hesap oluşturabilir; hesap "onay bekliyor" kalır ve elçi Yönetim → "Onay bekleyenler"den onaylayana (ya da reddedene) kadar hiçbir veri göremez. "Üye ekle" ile davet edilen kişi, kendisine özel kayıt linkiyle (token'lı) kayıt olursa onaysız girer ve planlanan komite rolünü alır. Kontrol veritabanında yapılır (migration 0009).
- E-posta doğrulama kapalı. Sitenin e-posta göndermesi gerekmez.
- "Şifremi unuttum" e-postası yok. Şifresini unutan kişiye elçi, yönetim panelinden geçici şifre atar. Kullanıcı geçici şifreyle girince yeni şifre belirlemeden siteyi kullanamaz; bu da veritabanında uygulanır (geçici şifreyle hiçbir veri okunamaz).
- Erişim: profil aktif, onaylı **ve** e-posta hâlâ davet listesinde olmalı (onaylamak e-postayı listeye ekler). Pasife alınan ya da listeden çıkarılan kullanıcı oturumdan çıkarılır.
- İlk elçi kurulumda bir komutla oluşturulur (`npm run bootstrap:ambassador`), geçici şifreyle.
- E-posta doğrulama kapalı olduğu için davetli bir adresi bilen başkası önce kayıt olabilir; ama token'sız kayıt sadece "onay bekliyor" hesap açar, rol ve erişim almaz. Elçi bu kişiyi reddeder, gerçek kişiye geçici şifre atayabilir.

### Geliştirme

- İki Supabase projesi: geliştirme (`hsd-hitit-dev`) ve canlı (`hsd-hitit`). İkisinde de e-posta + şifre girişi açıktır.
- Test hesabı ve "Test girişi" yok; denemeler gerçek hesaplarla yapılır.

## 1. Aşama kapsamı

1. Temel yapı: kullanıcılar, roller, yetkiler, onay kutusu, bildirimler, komiteler arası görevler, işlem geçmişi, hatırlatmalar
2. Ana sayfa: Takvim
3. YouTube komitesi sayfası
4. Medium komitesi sayfası
5. Diğer komiteler için boş sayfa iskeleti: Sosyal Medya, Organizasyon ve Sponsorluk, Teknik, PR ve Üye İlişkileri

Sosyal Medya'nın tam akışı 2. aşamada gelir. 1. aşamada ihtiyaç duyduğu tek şey, gelen görevleri görüp güncelleyebileceği bir görev listesi.

## Roller ve yetkiler

Her kullanıcının bir genel rolü ve komite başına en fazla bir komite rolü olur. Bir kişi birden fazla komitede olabilir.

### Genel roller

- `ambassador`: Kampüs Elçisi. Tek kişi. Her şeyi görür, her şeyi yapar, onaya ihtiyacı yoktur.
- `ambassador_assistant`: Elçi Yardımcısı. Her şeyi görür ve yapar, ama kritik işlemler elçinin onayına düşer.
- `member`: Üye.

### Komite rolleri

- `head`: Komite Başkanı. Kendi komitesinde tam yetkilidir.
- `vice_head`: Başkan Yardımcısı. Kendi komitesinde yetkilidir, ama kritik işlemler başkanın onayına düşer.
- `core`: Core Team üyesi. Kendi komitesinin işlerini yapar (ör. Medium'da editörlük).

Rol çakışması: Bir kişinin birden fazla rolü varsa güçlü olan geçerlidir. Örneğin YouTube başkanı olan bir elçi yardımcısı, YouTube'daki kritik işlemleri onaysız yapar.

### Herkesin yapabildikleri

- Takvimi, arşiv linklerini ve tüm komite sayfalarını görmek (salt okunur)
- YouTube'a konuşmacı önermek
- Medium'a yazı linki eklemek (kendi yazısı için)

### Kritik işlemler

Yardımcılar bu işlemleri yaptığında işlem hemen uygulanmaz. Bir `approval_requests` kaydı oluşur ve onaylanınca uygulanır.

- Durum değiştirme (YouTube öneri durumu, Medium yazı durumu)
- Kayıt silme
- Rol atama ve rol kaldırma
- Yayın tarihini kesinleştirme

Diğer işlemler doğrudan uygulanır: kayıt ekleme, not yazma, alan düzenleme.

Onaylayan kişi:

- `ambassador_assistant` için onaylayan elçidir.
- `vice_head` için onaylayan o komitenin başkanıdır. Başkan yoksa elçi onaylar.
- Elçi her bekleyen işlemi onaylayabilir.

### Uygulama

- Yetki kontrolü tek bir yerde yapılsın: `can(user, action, committeeId?)` ve `requiresApproval(user, action, committeeId?)` fonksiyonları.
- Aynı kurallar Supabase RLS politikalarıyla veritabanında da uygulansın. Arayüzde bir butonu gizlemek tek başına yeterli değil.

## Veri modeli (taslak)

```
profiles            id (= auth.users.id), full_name, email, linkedin_url,
                    global_role [ambassador|ambassador_assistant|member],
                    is_active, must_change_password, created_at
allowed_emails      email, invited_by, created_at          -- davet listesi
committees          id, slug, name, is_active, sort_order   -- youtube, medium, social-media,
                                                            -- organization, technical, pr
                                                            -- slug sabit, name değişebilir;
                                                            -- is_active = false: arşivlenmiş
committee_members   user_id, committee_id, role [head|vice_head|core]

events              id, title, description, starts_at, ends_at,
                    committee_id, status [planned|done],
                    source_type [manual|yt_broadcast|medium_post|opportunity],
                    source_id, created_by
archive_links       id, committee_id, kind [youtube|medium], title, url,
                    published_at, created_by

approval_requests   id, requested_by, approver_scope [ambassador|committee_head],
                    committee_id, action, target_table, target_id,
                    payload jsonb, status [pending|approved|rejected],
                    decided_by, decided_at, note, created_at
tasks               id, from_committee_id, to_committee_id, title, description,
                    source_type, source_id, assignee_id,
                    status [open|accepted|done], due_at, created_at
notifications       id, user_id, title, body, link, read_at, created_at
audit_log           id, user_id, action, target_table, target_id,
                    before jsonb, after jsonb, created_at

yt_suggestions      id, speaker_full_name, linkedin_url, can_moderate bool,
                    suggested_by, status (aşağıda), hsd_sent_at, hsd_replied_at,
                    notes, created_at
yt_broadcasts       id, suggestion_id, scheduled_at, questions_sent bool,
                    social_posted bool, created_at

medium_posts        id, author_id, title, url, editor_id, status (aşağıda),
                    hsd_sent_at, hsd_replied_at, head_note, published_url,
                    created_at
medium_reviews      id, post_id, written_by, kind [editor|hsd|head], note, created_at
```

`private.settings` (API'den erişilemez): veritabanına özel ayarlar, ör. `environment = dev`.

## Ana sayfa: Takvim

- Ay ve hafta görünümü
- İki etkinlik tipi farklı renkte: Planlanan ve Yapıldı
- Komiteye göre filtre
- Otomatik düşen kayıtlar:
  - `yt_broadcasts.scheduled_at`
  - Paylaşılan Medium yazıları (paylaşım tarihi)
- Elle etkinlik ekleme: elçi, elçi yardımcısı ve komite başkanları/yardımcıları ekleyebilir.
- Tarihi geçen planlı etkinliği "Yapıldı" olarak işaretleme

## YouTube komitesi

Sekmeler: Önceki Yayınlar · Konuşmacı Önerileri · Yayın Planlama

### Önceki Yayınlar

`archive_links` (kind = youtube) listesi. Ekleme yetkisi: YouTube komitesi ve elçi.

### Konuşmacı Önerileri

Form (herkes açabilir):

- Konuşmacı ad soyad
- LinkedIn linki
- Moderatörlük yapabilir mi? (Evet/Hayır)

Öneren kişi otomatik kaydedilir. Aynı isim veya aynı LinkedIn linki daha önce önerilmişse "Bu isim zaten önerildi" uyarısı göster. Tüm öneriler herkese görünür.

Durumlar:

```
suggested               Önerildi
hsd_sent                HSD onayına gönderildi
hsd_approved            HSD onayladı
hsd_rejected            HSD reddetti          (son)
contacted               İletişime geçildi
in_contact              İletişim devam ediyor
positive                Olumlu sonuçlandı     (son → yayın planlamaya geçer)
negative                Olumsuz sonuçlandı    (son)
```

İzin verilen geçişler:

```
suggested     → hsd_sent
hsd_sent      → hsd_approved | hsd_rejected
hsd_approved  → contacted
contacted     → in_contact | positive | negative
in_contact    → positive | negative
```

Durumu kim değiştirir:

- HSD adımları (`hsd_sent`, `hsd_approved`, `hsd_rejected`): elçi. Elçi yardımcısı da yapabilir, ama onaya düşer.
- İletişim adımları (`contacted` ve sonrası): YouTube başkanı ve core team. Başkan yardımcısının değişikliği onaya düşer. Elçi her zaman değiştirebilir.

`hsd_sent` seçildiğinde `hsd_sent_at`, HSD yanıtı seçildiğinde `hsd_replied_at` otomatik dolar.

`positive` olunca otomatik olarak:

1. Bir `yt_broadcasts` kaydı oluşur.
2. Sosyal Medya komitesine bir `tasks` kaydı açılır: "Tasarım ve duyuru: {konuşmacı}".
3. Sosyal Medya başkanına ve üyelerine bildirim gider.

### Yayın Planlama

- Yayın tarihi ve saati
- Sorular konuşmacıya iletildi mi? (YouTube komitesi işaretler)
- Sosyal medya paylaşım yaptı mı? (Sosyal Medya komitesi işaretler; ilgili görev "done" olunca otomatik işaretlenir)

## Medium komitesi

Sekmeler: Önceki Yazılar · Yazı Süreci

### Önceki Yazılar

`archive_links` (kind = medium) listesi.

### Yazı Süreci

Ekleme: Herkes kendi yazısının başlığını ve linkini ekleyebilir (Google Docs veya taslak linki).

Durumlar:

```
submitted          Link eklendi
in_review          Editör atandı / incelemede
revision_needed    Editör revize istedi
revised            Yazar düzeltti
editor_approved    Editör onayladı
hsd_sent           HSD onayına gönderildi
hsd_revision       HSD'den revize geldi
published          Paylaşıldı (son)
```

İzin verilen geçişler:

```
submitted        → in_review              (editör atanınca)
in_review        → revision_needed | editor_approved
revision_needed  → revised                (yazar)
revised          → in_review | revision_needed | editor_approved
editor_approved  → hsd_sent               (Medium başkanı)
hsd_sent         → hsd_revision | published
hsd_revision     → revised                (yazar düzeltir, tekrar editöre döner)
```

Kim ne yapar:

- Editör atama: Medium başkanı. Başkan yardımcısının ataması onaya düşer. Sadece Medium komitesi üyeleri editör olarak atanabilir.
- Revize notu ve editör onayı: atanmış editör
- Düzeltme bildirimi: yazar
- HSD'ye gönderme, HSD revizesini girme, paylaşıldı olarak işaretleme: Medium başkanı (veya elçi)

Her not `medium_reviews` tablosuna geçmişiyle yazılır (editör notu, HSD revizesi, başkan notu). Eski notlar silinmez, sırayla gösterilir.

Her durum değişikliğinde ilgili kişiye (yazar, editör ya da başkan) bildirim gider.

## Ortak parçalar

- **Onay Bekleyenler sayfası:** Onaylayan kişi kendi bekleyen işlemlerini görür. Onayla veya reddet, isteğe bağlı not ekle. Onaylanınca işlem uygulanır ve isteyen kişiye bildirim gider.
- **HSD'de Bekleyenler paneli (elçi için):** `hsd_sent` durumundaki tüm YouTube önerileri ve Medium yazıları tek listede. En uzun bekleyen en üstte, gün sayısı görünür.
- **Hatırlatmalar:** Günlük zamanlanmış iş (Supabase `pg_cron` veya Vercel Cron). HSD'de 7 günden uzun bekleyen kayıtlar için elçiye ve ilgili başkana bildirim gönderir. Bu iş aynı zamanda ücretsiz Supabase projesinin hareketsizlikten duraklatılmasını önler.
- **Bildirimler:** Site içi bildirim zili. E-posta bildirimi şimdilik yok, ama sonradan eklenebilecek şekilde tasarla.
- **İşlem geçmişi:** Tüm durum değişiklikleri, silmeler, rol değişiklikleri ve geçici şifre atamaları `audit_log`'a yazılır. Elçi bu geçmişi görebilir.
- **Komite şablonu:** YouTube ve Medium ortak bir yapıyla kurulsun: sekmeler, kayıt listesi, durum rozeti, durum geçiş butonları, notlar. Sonraki komiteler (Sosyal Medya, Organizasyon, Teknik) bu şablonu yeniden kullanacak. Durum ve geçiş tanımları, kod içine dağılmak yerine komite başına tek bir yapılandırma dosyasında dursun.

## Yönetim (elçi)

- Davet listesine e-posta ekleme ve çıkarma
- Kullanıcıya genel rol ve komite rolü atama; kişiyi komiteye ekleme ve komiteden çıkarma
- Komite yönetimi: yeni komite ekleme, adını değiştirme, sırasını değiştirme, arşivleme (silme yok)
- Kullanıcıya geçici şifre atama (şifremi unuttum yerine). Kullanıcının açık oturumları kapanır, ilk girişte yeni şifre belirlemesi zorunludur.
- Kullanıcıyı pasife alma (mezuniyet). Pasif kullanıcı giriş yapamaz, ama geçmiş kayıtları durur.
- Elçi devri: elçi rolünü başka birine aktarma. Eski elçi üye olur.

Elçi yardımcısı bu işlemlerin çoğunu yapabilir; çıkarma, rol değiştirme, pasife alma ve arşivleme gibi kritik olanlar elçinin onayına düşer. Geçici şifre atama ve elçi devri sadece elçidir. Güncel liste yönetim sayfasındaki "Yetkiler" sekmesindedir. Onay sistemi 3. adımda gelene kadar onay gerektiren işlemler engellenir ve kullanıcıya bildirilir.

## Uygulama sırası

Her adımın sonunda çalışan bir site olsun. Bir sonraki adıma geçmeden önce kullanıcıya göster.

1. Proje kurulumu, Supabase bağlantısı, e-posta + şifre girişi, davet listesi kontrolü, geçici şifre ve ilk girişte şifre değiştirme (veritabanı tarafı), test kullanıcıları
2. Profiller, komiteler (yönetim sayfasından eklenip arşivlenebilir), roller, yönetim sayfası (geçici şifre atama butonu dahil), yetki tablosu ile `can()` ve `requiresApproval()` fonksiyonları, RLS politikaları
3. Onay Bekleyenler, bildirimler, işlem geçmişi
4. Takvim (önce elle eklenen etkinliklerle)
5. Komite şablonu + YouTube komitesi (öneriler, durum akışı, yayın planlama, arşiv)
6. Komiteler arası görevler + Sosyal Medya'nın görev listesi
7. Medium komitesi
8. HSD'de Bekleyenler paneli ve günlük hatırlatma işi
9. Boş komite sayfaları, son kontroller, kurulum ve devir için README

Her adımda yetki kurallarını test et: her rol için bir test kullanıcısı (sadece geliştirme projesinde) kullan ve izinsiz işlemlerin hem arayüzde hem veritabanında engellendiğini doğrula.

## Açık kararlar

Henüz netleşmemiş konular. Karar verildikçe ilgili bölüme taşınır ve buradan silinir.

- Yeni açılan bir komitenin ortak şablon dışında neye ihtiyacı olacak? (Şimdilik: görevler, arşiv linkleri, üye listesi.)
- Sosyal Medya'nın tam akışı (2. aşama).
- Organizasyon ve Sponsorluk, Teknik, PR ve Üye İlişkileri komitelerinin kendi akışları olacak mı?
- Geliştirme projesinde elçi kim olsun: "Test Elçi" mi, gerçek elçi hesabı mı? (Önerilen: dev'de Test Elçi elçi; gerçek elçi hesabı canlı projede.)
- Arşivlenen bir komitenin sayfası herkese görünmeye devam etsin mi, sadece elçiye mi?
- Komite başkanı kendi komitesine kişi ekleyip çıkarabilsin mi? (Şimdilik hayır, sadece elçi ve elçi yardımcısı. Açmak `permission_rules` tablosuna bir satırdır.)
- Elçi devrinde eski elçi üye mi olsun, elçi yardımcısı mı? (Şimdilik üye.)
- Bir komitenin birden fazla başkan yardımcısı olabilir mi? (Şimdilik evet; başkan tektir.)
