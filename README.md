# HSD Hitit Yönetim Sitesi

HSD Hitit kulübünün iç yönetim sitesi. Next.js (App Router, TypeScript) + Tailwind,
Supabase (Postgres, Auth, RLS), Vercel. Kapsam ve kurallar: [PLAN.md](PLAN.md).

> Bu README 1. adımın kurulumunu anlatır. Tam devir rehberi 9. adımda tamamlanacak.

## Hesaplar

Tüm servis hesapları **kulübün ortak Google hesabıyla** açılır, kişisel hesapla değil.
Ücretsiz katmanların dışına çıkılmaz.

Ücretsiz katmanın izin verdiği iki Supabase projesi kullanılır:

| Proje | Kullanım |
|---|---|
| `hsd-hitit-dev` | Geliştirme (`npm run db:mark-dev` ile işaretli) |
| `hsd-hitit` | Canlı site (Vercel) |

İkisinde de giriş e-posta + şifreyledir.

## 1. Supabase projesi

1. Kulüp hesabıyla <https://supabase.com> → **New project**. Veritabanı şifresini
   güvenli bir yere kaydet.
2. **Authentication → Sign In / Providers**:
   - **Email** açık.
   - **Confirm email** kapalı (site e-posta göndermez).
   - **Allow new users to sign up** açık. Davet kontrolünü veritabanı yapar;
     listede olmayan e-posta ve kayıt linkindeki gizli anahtarı olmayan kişi hesap açamaz.
   - **Minimum password length** 8 (sitedeki kuralla aynı; Auth API'si doğrudan
     çağrılırsa da geçerli olsun diye).
3. **Project Settings → API Keys**: Project URL ve publishable (ya da anon) anahtarı.
   Secret / service_role anahtarına gerek yok, hiçbir yere koyma.
4. **Connect** düğmesi → **Session pooler** bağlantı adresi. `[YOUR-PASSWORD]` yerine
   veritabanı şifresini yaz.

## 2. Yerel kurulum

```bash
npm install
cp .env.example .env.local   # değerleri .env.local'a yaz, .env.example'a değil
npm run db:migrate           # supabase/migrations içindeki SQL'leri uygular
npm run bootstrap:ambassador -- elci@ornek.com "Ad Soyad"
npm run dev                  # http://localhost:3000
```

`.env.local` git'e girmez. `.env.example` sadece şablondur ve git'e girer; içine
gerçek şifre ya da anahtar yazma.

`bootstrap:ambassador` sadece ilk kurulumda bir kez çalıştırılır: e-postayı davet
listesine ekler, hesabı **geçici şifreyle** açar ve Kampüs Elçisi yapar. Geçici şifre
ekrana yazılır; elçi ilk girişte kendi şifresini belirler. Diğer herkesi elçi siteden
yönetir (2. adım).

### Geliştirme projesini işaretle

Geliştirme projesini bir kez işaretle (proje ref'i URL'deki `https://<ref>.supabase.co`):

```bash
npm run db:mark-dev -- <proje-ref>
```

### Yerel testler (Supabase gerekmez)

```bash
npm test
```

`tests/` içindeki testler migration'ları bilgisayarda geçici bir Postgres'te (PGlite)
çalıştırır; yetki kurallarını, yönetim fonksiyonlarını ve uygulamadaki `can()` ile
veritabanındaki `permission_mode()`'un aynı sonucu verdiğini kontrol eder. Gerçek
Supabase'in yerini tutmaz.

**Canlı projede `db:mark-dev` çalıştırma.** İşaretlenmemiş bir veritabanı
`@hsdhitit.test` e-postalarıyla hesap açılmasını reddeder.

## Kullanıcı işlemleri

- **Üye ekleme ve kayıt:** Elçi (ya da yardımcısı) Yönetim → "Üye ekle / Davetler"
  sekmesinde e-postayı, istenirse adı ve komite rolünü girer. Kişiye özel kayıt linki
  (`/signup?email=…&token=…`, "Kayıt bekleyenler" listesinden kopyalanır) sadece ona
  gönderilir; link yanlış kişiye gittiyse "Linki yenile" eskisini geçersiz kılar. kişi kendi şifresiyle hesap açar ve
  komite rolü otomatik verilir. Hesabı zaten varsa rol hemen uygulanır. Ad ve LinkedIn
  linki sonradan "Profilim" sayfasından değiştirilir.
- **Şifremi unuttum:** E-posta yok. Elçi yönetim panelinden geçici şifre atar
  (`set_temporary_password`); kişinin oturumları kapanır, geçici şifreyle girince yeni
  şifre belirlemeden devam edemez.
- **E-posta değişikliği:** Kapalı (giriş e-postası davet listesine bağlı). Gerekirse
  eski e-posta davetten çıkarılır, yenisi davet edilir.
- **Pasife alma:** Profil pasif ya da e-posta listeden çıkmışsa kişi bir sonraki
  istekte oturumdan çıkarılır.

## Sayfalar

- **YouTube** (`/youtube`): Önceki Yayınlar (başlık videoya link), Konuşmacı Önerileri
  (aynı isim/LinkedIn uyarısı, durum akışı `src/workflows/youtube.ts`), Yayın Planlama
  (öneri "Olumlu sonuçlandı" olunca oluşur).
- **Medium** (`/medium`): paylaşılan yazılar, başlık yazıya link. Editör/revize süreci
  plan adımı 7'de.
- **Raporlar** (`/reports`): her komitenin raporları; başlık Drive'daki rapora link,
  komiteye göre filtre.
- **Üyeler** (`/members`): komitelere göre üye listesi, isim LinkedIn'e link.

YouTube, Medium ve raporlar tek bir `archive_links` tablosunda (`kind` alanı) durur. Link
ekleme/düzenleme kaydın komitesindeki başkan, başkan yardımcısı ve core team'e açıktır;
silme kritik işlemdir. Ayrıntı: Yönetim → Yetkiler.

## Siteyi değiştirirken

Ayrıntı ve gerekçe: PLAN.md → "Genişletilebilirlik ilkeleri". Kısaca:

- **Komite ve üye değişiklikleri koda dokunmadan yapılır:** yönetim sayfasından komite
  eklenir, adı değişir, arşivlenir; kişi komiteye eklenir ya da çıkarılır. Hiçbir şey
  silinmez: komiteler arşivlenir, kullanıcılar pasife alınır.
- **Yeni durum ya da geçiş:** sadece ilgili komitenin yapılandırma dosyasına
  (`src/workflows/<komite>.ts`) eklenir.
- **Yeni yetki:** yeni bir migration ile `permission_actions` tablosuna işlem,
  `permission_rules` tablosuna kimin yapabileceği eklenir; işlemin adı
  `src/lib/permissions.ts` içindeki `Action` listesine yazılır. `can()` fonksiyonu
  değişmez. Mevcut bir kuralı değiştirmek de (ör. başkana yetki vermek) bir satırdır.
- **Veritabanı değişikliği:** her zaman yeni bir numaralı dosya
  (`supabase/migrations/0002_...sql`). Canlıda uygulanmış bir dosya asla düzenlenmez.
- **Roller ve durumlar `enum` değil, metin + `check` kuralı:** değer eklemek ya da
  kaldırmak için yeni bir migration ile kuralı güncellemek yeterli.

## Nasıl çalışıyor

- **Davet kontrolü:** `auth.users` tablosuna eklenen her kullanıcı için
  `handle_new_user` tetikleyicisi çalışır. E-posta `allowed_emails` içinde yoksa ya da
  kayıttaki `invite_token` davetinkiyle aynı değilse kayıt iptal edilir; varsa bir
  `profiles` satırı açılır.
- **Güvenlik:** `SECURITY.md` (denetim adımları, bulgular). `tests/security.test.mjs`
  her `npm test`'te yeni tablo, fonksiyon ve sayfaları aynı kurallarla kontrol eder.
- **Erişim:** `access_status()` şunlardan birini döner: `ok`, `must_change_password`,
  `no_access`. `has_access()` sadece `ok` için true'dur ve tüm RLS politikaları buna
  dayanır, yani geçici şifreli kullanıcı hiçbir veri okuyamaz.
- **Geçici şifre:** `set_temporary_password()` sadece elçi çağırabilir. Şifre her
  değiştiğinde `handle_password_change` tetikleyicisi zorunlu değiştirme işaretini
  kaldırır.
- **Oturum:** `src/proxy.ts` her istekte Supabase oturumunu yeniler, oturum yoksa
  `/login`'e yönlendirir. Sayfalar kullanıcıyı `getCurrentUser()` ile alır
  (`src/lib/auth.ts`); geçici şifreli kullanıcı `/change-password`'e gönderilir.
- **Yetki:** `permission_mode(işlem, komite)` → `direct` (doğrudan), `approval` (onaya
  düşer) ya da izin yok. Elçi her şeyi doğrudan yapar; diğer roller `permission_rules`
  tablosundan okunur, komite rolleri sadece kendi (arşivlenmemiş) komitelerinde sayılır.
  En güçlü rol geçerlidir. Uygulamada aynısı `can()` / `requiresApproval()`
  (`src/lib/permissions.ts`).
- **Yönetim işlemleri:** tablolara doğrudan yazılamaz (RLS). Her işlem veritabanındaki bir
  fonksiyondan geçer (`admin_invite`, `admin_set_committee_role`, `committee_create`…) ve
  fonksiyon yetkiyi kendisi kontrol eder. Arayüzde butonun gizlenmesi sadece kolaylıktır.

## Klasörler

```text
src/app/(app)/        giriş yapılmış sayfalar: takvim, admin (yönetim)
src/app/              giriş sayfaları: login, signup, change-password, auth/signout
src/components/       ortak arayüz parçaları
src/lib/supabase/     Supabase istemcileri (sunucu, tarayıcı, proxy)
src/lib/auth.ts       getCurrentUser()
src/lib/permissions.ts can(), requiresApproval()
src/lib/authz.ts      can() için gereken kullanıcı verisini yükler
supabase/migrations/  veritabanı değişiklikleri, sırayla uygulanır
scripts/              migration, dev işareti, ilk elçi
tests/                yerel Postgres testleri (npm test)
```
