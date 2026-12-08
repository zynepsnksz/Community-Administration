import "server-only";
import { revalidatePath } from "next/cache";
import type { ActionState } from "@/components/action-form";
import { createClient } from "@/lib/supabase/server";

// Calls a database function and turns its error into a message code. The
// functions check permissions themselves; hiding a button is not protection.
export async function runRpc(
  fn: string,
  args: Record<string, unknown>,
  revalidate: string | string[],
): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc(fn, args);
  if (error) return { error: /^[A-Z_]+$/.test(error.message) ? error.message : "unknown" };
  for (const path of [revalidate].flat()) revalidatePath(path);
  return { ok: true };
}

export const str = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();
