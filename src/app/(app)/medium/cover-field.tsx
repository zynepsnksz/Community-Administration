// Optional cover photo in the add form (everyone, 0023) and the publish form.
export function CoverField() {
  return (
    <label className="grid gap-1 text-sm">
      <span className="text-slate-600">Kapak fotoğrafı (isteğe bağlı)</span>
      <input name="cover" type="file" accept="image/jpeg,image/png,image/webp" className="text-sm" />
      <span className="text-xs text-slate-500">
        JPG, PNG ya da WEBP, en fazla 2 MB. Seçmezsen yayınlanınca yazının Medium görseli denenir, bulunamazsa HSD logosu görünür.
      </span>
    </label>
  );
}
