import Link from "next/link";
import { AuthCard } from "@/components/auth-card";
import { AuthForm, Field } from "@/components/auth-form";
import { authMessage } from "@/lib/messages";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { signIn } from "./actions";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  // Set by redirects from /auth/signout and sign-up (deactivated, pending approval).
  const error = (await searchParams).error;
  const message = authMessage(error);

  if (!isSupabaseConfigured) {
    return (
      <AuthCard subtitle="Kulüp yönetim sitesi">
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          Supabase bağlantısı yapılandırılmamış. <code>.env.local</code> dosyasını
          README&apos;deki adımlara göre doldur.
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard subtitle="Kulüp yönetim sitesi">
      {message && (
        <p
          role="alert"
          className={`rounded-lg p-3 text-sm ${
            error === "pending" ? "bg-amber-50 text-amber-800" : "bg-red-50 text-red-700"
          }`}
        >
          {message}
        </p>
      )}

      <AuthForm action={signIn} submitLabel="Giriş yap" pendingLabel="Giriş yapılıyor…">
        <Field label="E-posta" name="email" type="email" autoComplete="email" />
        <Field label="Şifre" name="password" type="password" autoComplete="current-password" />
      </AuthForm>

      <div className="space-y-1 text-center text-sm text-slate-600">
        <p>
          Hesabın yok mu?{" "}
          <Link href="/signup" className="font-medium text-slate-900 underline">
            Hesap oluştur
          </Link>
        </p>
        <p className="text-xs text-slate-500">
          Şifreni unuttuysan Kampüs Elçisi&apos;nden geçici şifre iste.
        </p>
      </div>
    </AuthCard>
  );
}
