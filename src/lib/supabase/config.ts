export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

// Lets the site start (and show a setup notice) before .env.local is filled in.
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);
