import "server-only";
import type { createClient } from "@/lib/supabase/server";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

// Cover photos for YouTube links (migration 0011): public Storage bucket
// "covers", one file per link at youtube/<link id>.<ext>.
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const MAX_COVER_BYTES = 2 * 1024 * 1024;

// A file picked in a form, or null when the field was left empty.
export function coverFile(formData: FormData): File | null {
  const file = formData.get("cover");
  return file instanceof File && file.size > 0 ? file : null;
}

// Error code for a file that cannot be a cover, or null.
export function checkCover(file: File): string | null {
  if (!TYPES[file.type]) return "INVALID_COVER_TYPE";
  if (file.size > MAX_COVER_BYTES) return "COVER_TOO_LARGE";
  return null;
}

async function removeOld(supabase: SupabaseClient, linkId: string) {
  await supabase.storage.from("covers").remove(Object.values(TYPES).map((ext) => `youtube/${linkId}.${ext}`));
}

// Uploads the file and saves its address on the link. Storage policies and
// link_set_cover both check the permission.
export async function saveCover(supabase: SupabaseClient, linkId: string, file: File): Promise<string | null> {
  const invalid = checkCover(file);
  if (invalid) return invalid;
  await removeOld(supabase, linkId);
  const path = `youtube/${linkId}.${TYPES[file.type]}`;
  const { error } = await supabase.storage.from("covers").upload(path, file, {
    contentType: file.type,
    upsert: true,
  });
  if (error) return /row-level security|unauthorized|403/i.test(error.message) ? "NOT_ALLOWED" : "COVER_UPLOAD_FAILED";
  // ?v= so browsers load the new image after a replacement.
  const url = `${supabase.storage.from("covers").getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
  const { error: rpcError } = await supabase.rpc("link_set_cover", { p_id: linkId, p_cover_url: url });
  return rpcError ? (/^[A-Z_]+$/.test(rpcError.message) ? rpcError.message : "unknown") : null;
}

export async function clearCover(supabase: SupabaseClient, linkId: string): Promise<string | null> {
  const { error } = await supabase.rpc("link_set_cover", { p_id: linkId, p_cover_url: null });
  if (error) return /^[A-Z_]+$/.test(error.message) ? error.message : "unknown";
  await removeOld(supabase, linkId);
  return null;
}
