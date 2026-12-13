# Güvenlik denetimi

Bu dosya iki şey içerir: her yeni özellikten sonra tekrarlanan denetim adımları ve
bulunan açıkların kaydı. Denetim kaynak kod üzerindendir; canlı siteye saldırı yapılmaz.

## Otomatik kontroller (her `npm test`)

`tests/security.test.mjs` yeni eklenen her tabloyu, fonksiyonu ve sayfayı da kapsar:

- `public` şemasındaki her tabloda RLS açık; politikalar sadece `SELECT` ve hepsi bir
  erişim kontrolüne (`has_access`, `*_visible`, `*_access`) dayanıyor.
- Her `security definer` fonksiyonda `set search_path = ''` var.
- `anon` hiçbir `public` fonksiyonunu çağıramıyor (`revoke … from public, anon`).
- Her `public` fonksiyon işe `has_access()` / `require_permission()` ile başlıyor.
- Giriş yapmamış, pasif, davetten çıkarılmış ve geçici şifreli kullanıcı hiçbir tabloda
  satır göremiyor ve yazma fonksiyonlarını kullanamıyor.
- Üye kendi rolünü yükseltemiyor, tablolara doğrudan yazamıyor.
- Kayıt davet linkindeki gizli anahtar olmadan açılamıyor; giriş e-postası değişmiyor.
- Uygulama kodunda servis anahtarı, `dangerouslySetInnerHTML`, beklenmeyen
  `NEXT_PUBLIC_*` değişkeni ve `rel`'siz `target="_blank"` yok; geliştirme anahtarları
  üretimde kapalı; her sayfa kullanıcıyı yüklüyor; link olarak gösterilen her sütunda
  http(s) kuralı var.

Bir test kırılırsa yeni kod düzeltilir. İzin listesine ekleme ancak neden güvenli
olduğunu söyleyen bir yorumla yapılır.

## Elle denetim adımları (her yeni özellikten sonra)

1. **Yeni migration'lar:** Her yeni fonksiyon kimin çağırabileceğini doğru kontrol
   ediyor mu? `require_permission`'a verilen komite, kaydın gerçekten ait olduğu komite mi
   (çağıranın gönderdiği değer değil)? Kayıt id'si alan fonksiyonlarda kayıt başka bir
   komiteye/kişiye mi ait (IDOR)? Durum geçişleri atlanabiliyor mu?
2. **Okuma politikaları:** Gizli olması gereken sütun (not, e-posta, token) herkese açık
   bir tabloda mı? Gerekirse ayrı tablo ya da `security definer` okuma fonksiyonu.
3. **Server action'lar** (`src/app/(app)/*/actions.ts`): Sadece formu toplayıp
   `runRpc` ile veritabanı fonksiyonunu mu çağırıyor? Gizli anahtar, ek istemci, istemciden
   gelen rol/kullanıcı id'sine güvenme var mı?
4. **Sayfalar:** Butonu gizlemek koruma sayılmaz; aynı kural SQL'de de var mı?
   `src/lib/permissions.ts` ile SQL aynı mı (`tests/permissions.test.mjs`)?
5. **Kayıt / giriş akışı:** Supabase Auth API'si anon anahtarla doğrudan çağrılabilir;
   her kural veritabanında (tetikleyici, fonksiyon) olmalı, sadece sitede değil.
6. **Kullanıcı girdisi:** Link olarak gösterilen her alan http(s) kontrolünden geçiyor mu?
7. **Gizli değerler:** `.env.local` git'e girmiyor; servis anahtarı hiçbir yerde yok.
8. Bulguları aşağıdaki tabloya ekle, yüksekleri kapat, testini `security.test.mjs`'e yaz.

## Bulgular

Önem: **Yüksek** (yetki/hesap ele geçirme), **Orta**, **Düşük**, **Bilgi**.

### 2026-12-08 denetimi (migration 0001–0006 ve açık kayıt + onay taslağı)

| # | Önem | Nerede | Sorun ve etkisi | Durum |
|---|------|--------|-----------------|-------|
| H1 | Yüksek | `handle_new_user`, `/signup` | "Confirm email" kapalı ve kayıt sadece e-postanın davet listesinde olmasına bakıyordu. Davetli birinin adresini bilen herkes (ör. okul e-postası) onun yerine hesap açıp hemen onaylanıyor ve davetteki komite rolünü (başkanlık dahil) alıyordu. | **Kapatıldı (0008 + 0009):** Her davete gizli `invite_token`; kayıt linki `/signup?email=…&token=…`. Token'sız gelen davetli adres onay bekler, rol almaz. "Linki yenile" eskisini geçersiz kılar. |
| H2 | Yüksek | `handle_invite_added` (açık kayıt taslağı) | Bekleyen bir hesabın e-postası davet edilince hesap otomatik onaylanıyordu. E-posta doğrulanmadığı için biri, davet edileceğini tahmin ettiği bir adresle önceden kayıt olup davetle birlikte o kişinin yerine (ve rolüyle) içeri girebiliyordu. | **Kapatıldı (0009):** Davet bekleyen hesabı onaylamıyor; elçi "Onayla" ile açıkça onaylar. |
| M1 | Orta | `auth.users` | Confirm email kapalıyken `supabase.auth.updateUser({ email })` hemen uygulanıyordu. Bir üye giriş e-postasını henüz kayıt olmamış davetlinin adresine çevirip onun kaydını engelleyebiliyordu. | **Kapatıldı (0008):** E-posta değişikliği tetikleyiciyle kapalı. |
| M2 | Orta | `next.config.ts` | Güvenlik başlıkları yoktu; site başka bir sayfada çerçeve içinde açılıp yönetim butonlarına tıklatılabilirdi (clickjacking). | **Kapatıldı:** `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy`. |
| M3 | Orta | `medium_post_publish`, `medium_post_update` | Medium komitesindeki herkes (core dahil) herhangi bir yazıyı, durumu ne olursa olsun doğrudan "yayınlandı" yapabiliyor; PLAN.md'ye göre yayınlama Medium başkanı ya da elçinin işi. | **Kapatıldı (0013):** Yayınlama sadece elçi ve Medium başkanı. |
| M4 | Orta | Supabase ayarı | Site 8 karakter istiyor ama Auth API'si doğrudan çağrılırsa Supabase varsayılanı (6) geçerli. | **Açık (ayar):** Authentication → Sign In / Providers → Email → Minimum password length = 8. |
| M5 | Orta | Tablo izinleri | Supabase, `anon` ve `authenticated` rollerine yeni tablolarda DELETE, TRUNCATE, REFERENCES, TRIGGER veriyor. DELETE'i RLS durduruyor ama TRUNCATE RLS'e bakmaz. Site tablolara doğrudan yazmıyor. | **Kapatıldı (0010):** `authenticated` sadece SELECT, `anon` hiçbir şey; testte de kontrol ediliyor. |
| L1 | Düşük | `admin_invite_member` | Elçi yardımcısı aynı e-postayı komitesiz yeniden davet ederek elçinin planladığı komite rolünü sessizce silebiliyor. | Geçersiz (0018): yardımcı artık komite rollerini zaten doğrudan veriyor. |
| L2 | Düşük | `medium_post_update` | Editör olarak Medium komitesi dışından herhangi bir profil atanabiliyor (PLAN: sadece Medium üyeleri). | **Kapatıldı (0012):** Editör Medium komitesinden olmalı. |
| L3 | Düşük | `generateTemporaryPassword` | Geçici şifre ~21 bit (kelime-kelime-sayı). Supabase'in giriş hız sınırı tahmini zorlaştırıyor; yine de geçici şifre uzun süre kullanılmadan bırakılmamalı. | Kabul edildi |
| L4 | Düşük | `/auth/signout` GET | Başka bir siteden gelen bir link kullanıcının oturumunu kapatabilir (zararı sadece rahatsızlık). | Açık |
| L5 | Düşük | Metin alanları | Not, açıklama, başlık alanlarında uzunluk sınırı yok; bir üye çok büyük metinlerle veritabanını şişirebilir. | Açık |
| L6 | Düşük | `profiles.linkedin_url` | /members'ta link olarak gösteriliyor; kural sadece fonksiyondaydı, tabloda yoktu. | **Kapatıldı (0008):** Tabloya http(s) kuralı. |
| I1 | Bilgi | `profiles` okuma politikası | Erişimi olan her üye API üzerinden tüm üyelerin e-postasını okuyabilir (sayfada gösterilmese de). Kulüp içi için kabul edilebilir; bilinçli karar olmalı. | Bilgi |
| I3 | Bilgi | Tablo izinleri | Yeni Supabase projeleri `authenticated` rolüne tablo izni vermiyor; dev'de giriş bu yüzden bozuldu (0007_table_grants ile düzeltildi). İzinler sadece `select` olmalı; yazmalar fonksiyonlardan. | Bilgi |
| I2 | Bilgi | `.env.local` | `DEV_SKIP_AUTH=true` şu an açık (sadece `next dev`'de çalışır). Veritabanı gelince satırı sil. | Bilgi |

Kontrol edilip sorun bulunmayanlar: tüm tablolarda RLS ve sadece okuma politikaları;
yazmaların hepsi `require_permission` / `has_access` kontrollü `security definer`
fonksiyonlardan geçiyor; pasif/çıkarılmış/geçici şifreli kullanıcılar her istekte
engelleniyor; link alanları `javascript:` kabul etmiyor; servis anahtarı kullanılmıyor;
test girişi ve DEV_SKIP_AUTH üretim derlemesinde kapalı; server action'lar kullanıcının
kendi oturumuyla çalışıyor.

### 2026-12-13 denetimi (migration 0011–0020: kapaklar, Medium, yardımcı yetkileri, PR / Teknik / Sosyal Medya)

Yüksek önemli açık yok. `npm test` 84/84 geçti (güvenlik testleri dahil).

| # | Önem | Nerede | Sorun ve etkisi | Durum |
|---|------|--------|-----------------|-------|
| L7 | Düşük | `event_set_form` | Herhangi bir komite başkanı, elçinin onayladığı etkinlikler dahil her etkinliğin kayıt formu linkini değiştirebiliyor. Kötü niyetli bir başkan formu başka bir siteye (veri toplayan sahte form) yönlendirebilir. | Açık (öneri: sadece elçi, yardımcı ve etkinliği öneren) |
| L8 | Düşük | `archive_links.cover_url` (0011) | Kapak adresi kuralı herhangi bir alan adını kabul ediyor (`https://<herhangi>/storage/v1/object/public/covers/…`). Bağlantı düzenleme yetkisi olan biri başka sitedeki bir görseli kapak yapıp üyelerin IP'sini görebilir. Medium kapakları (0016) doğru şekilde sınırlı. | Açık (öneri: Supabase proje adresine sabitlemek) |
| L9 | Düşük | Görev puanları (0020) | Görevi atanan kişi kendi görevini "Tamamlandı" yapıyor; Top 3 puanı için başkan onayı yok. | Bilgi / ürün kararı |
| I4 | Bilgi | 0018 | Yardımcı artık geçici şifre atayabiliyor: elçi dışındaki herkesin (diğer yardımcılar dahil) hesabına girebilir. İstenen davranış; işlemlerin kaydı (kim, kime, ne zaman) tutulmuyor. | Bilgi (öneri: yönetim işlemleri günlüğü) |

Kontrol edilip sorun bulunmayanlar: yeni tablolarda RLS ve sadece okuma politikaları; görev, yorum, mentor, proje fikri ve şablon fonksiyonlarının hepsi erişim ve komite rolü kontrolü yapıyor; görev yalnızca komite üyesine atanabiliyor; otomatik görev tetikleyicileri `private` şemada ve dışarıdan çağrılamıyor; yeni link sütunlarının hepsinde http(s) kuralı var (test artık her `*url` sütununu otomatik kontrol ediyor); Medium kapak çekme (`medium-cover.ts`) sadece medium.com'a gidiyor, yönlendirmeleri tek tek kontrol ediyor, boyut ve süre sınırlı (SSRF yok); yardımcı elçinin hesabına, rolüne, şifresine dokunamıyor ve kendine komite rolü veremiyor.

