// Turkish messages for the ?error= codes used by the auth pages.
export const AUTH_MESSAGES: Record<string, string> = {
  invalid_credentials: "E-posta ya da şifre hatalı.",
  pending: "Hesabın oluşturuldu, Kampüs Elçisi onayladığında giriş yapabileceksin.",
  already_registered:
    "Bu e-postayla zaten bir hesap var. Giriş yap; şifreni bilmiyorsan Kampüs Elçisi'nden geçici şifre iste.",
  no_access: "Hesabının siteye erişimi yok. Erişim için Kampüs Elçisi ile iletişime geç.",
  missing_fields: "Tüm alanları doldur.",
  password_too_short: "Şifre en az 8 karakter olmalı.",
  password_mismatch: "Şifreler eşleşmiyor.",
  same_password: "Yeni şifre geçici şifreden farklı olmalı.",
  weak_password: "Bu şifre çok zayıf. Daha uzun ya da farklı bir şifre seç.",
  unknown: "Bir şeyler ters gitti. Tekrar dene.",
};

// Messages for site actions (admin, links, YouTube, profile). Keys are the
// codes raised by the database functions (migrations 0002, 0003), plus a few
// from the server actions.
export const ADMIN_MESSAGES: Record<string, string> = {
  NOT_ALLOWED: "Bu işlem için yetkin yok.",
  NEEDS_APPROVAL:
    "Bu işlem onay gerektiriyor. Onay sistemi 3. adımda eklenecek; şimdilik elçinin yapması gerekiyor.",
  INVALID_EMAIL: "Geçerli bir e-posta yaz.",
  INVALID_ROLE: "Geçersiz rol.",
  CANNOT_CHANGE_SELF_OR_AMBASSADOR:
    "Kendi hesabında ya da elçinin hesabında bu işlem yapılamaz. Elçi değişikliği için elçi devrini kullan.",
  USER_NOT_FOUND: "Kullanıcı bulunamadı.",
  COMMITTEE_NOT_FOUND: "Komite bulunamadı ya da arşivlenmiş.",
  COMMITTEE_HAS_HEAD: "Bu komitenin zaten bir başkanı var. Önce mevcut başkanın rolünü değiştir.",
  INVALID_TARGET: "Elçilik sadece aktif ve davetli başka bir kullanıcıya devredilebilir.",
  SLUG_TAKEN: "Bu adla bir komite zaten var.",
  INVALID_COMMITTEE: "Komite adı geçersiz.",
  CONFIRM_REQUIRED: "Onay kutusunu işaretle.",
  INVALID_TITLE: "Başlık boş olamaz.",
  INVALID_URL: "Link https:// ile başlamalı (ör. https://drive.google.com/...).",
  INVALID_NAME: "Ad soyad boş olamaz.",
  INVALID_KIND: "Geçersiz kayıt türü.",
  LINK_NOT_FOUND: "Kayıt bulunamadı; sayfayı yenile.",
  DUPLICATE_SUGGESTION: "Bu isim (ya da LinkedIn linki) zaten önerildi.",
  SUGGESTION_NOT_FOUND: "Öneri bulunamadı; sayfayı yenile.",
  INVALID_TRANSITION: "Bu durum değişikliği yapılamaz; sayfayı yenile.",
  BROADCAST_NOT_FOUND: "Yayın bulunamadı; sayfayı yenile.",
  DETAILS_REQUIRED: "Bu adım için formu doldur.",
  ALREADY_TAKEN: "Bu yazıyı başka bir editör aldı; sayfayı yenile.",
  INVALID_EDITOR: "İnceleyen editör Medium komitesinden olmalı.",
  POST_NOT_FOUND: "Yazı bulunamadı; sayfayı yenile.",
  INVALID_STATUS: "Geçersiz durum.",
  INVALID_DATE: "Tarih seç.",
  EVENT_NOT_FOUND: "Etkinlik bulunamadı ya da zaten karara bağlandı; sayfayı yenile.",
  INVALID_EVENT_TYPE: "Etkinlik türünü seç (yüz yüze, YouTube ya da online).",
  INVALID_BODY: "Not boş olamaz.",
  COVER_NOT_FOUND: "Yazının Medium görseli alınamadı. Link medium.com yazısı mı? Olmazsa fotoğrafı yükleyebilirsin.",
  INVALID_AUDIENCE: "Bu notu bu kişilere yazamazsın.",
  INVALID_FIELD: "Geçersiz alan.",
  INVITE_NOT_FOUND: "Davet bulunamadı; sayfayı yenile.",
  COVER_REQUIRED: "Bir fotoğraf seç.",
  INVALID_COVER_TYPE: "Kapak fotoğrafı JPG, PNG ya da WEBP olmalı.",
  COVER_TOO_LARGE: "Kapak fotoğrafı en fazla 2 MB olabilir.",
  COVER_UPLOAD_FAILED: "Fotoğraf yüklenemedi. Tekrar dene.",
  COVER_SAVED_LATER:
    "Yayın kaydedildi ama kapak fotoğrafı yüklenemedi. Yapılan yayınlarda kartın \"düzenle\" kısmından tekrar ekle.",
  NOT_PENDING: "Bu kişi onay beklemiyor; sayfayı yenile.",
  INVALID_ASSIGNEE: "Görev bu komitenin üyelerinden birine atanmalı.",
  VENUE_REQUIRED: "Mekan ayarlandı demek için önce mekanın adını yaz.",
  SPONSOR_NOT_FOUND: "Sponsor bulunamadı; sayfayı yenile.",
  DUPLICATE_PART: "Bu kişi bu kısımla zaten görevde.",
  PASSWORD_TOO_SHORT: "Şifre en az 8 karakter olmalı.",
  INVALID_SPECIES: "Bir hayvan türü seç.",
  INVALID_PET_NAME: "Hayvanının adı 1-20 karakter olmalı.",
  INVALID_COLOR: "Bir renk seç.",
  PET_NOT_FOUND: "Önce bir hayvan sahiplen.",
  ACCESSORY_SLOT_TAKEN: "Her yere (baş, göz, boyun, sırt) tek aksesuar takılabilir.",
  ACCESSORY_LOCKED: "Bu aksesuar henüz açılmadı; sayfayı yenile.",
  INVALID_RECIPIENT: "Puanı alacak kişiyi seç (kendine puan veremezsin).",
  INVALID_POINTS: "Puan 1 ile 20 arasında olmalı.",
  INVALID_REASON: "Puanın nedenini yaz (en fazla 200 karakter).",
  saved: "Kaydedildi.",
  unknown: "Bir şeyler ters gitti. Tekrar dene.",
};

export function adminMessage(code: string | undefined) {
  if (!code) return null;
  return ADMIN_MESSAGES[code] ?? ADMIN_MESSAGES.unknown;
}

export function authMessage(code: string | undefined) {
  if (!code) return null;
  return AUTH_MESSAGES[code] ?? AUTH_MESSAGES.unknown;
}
