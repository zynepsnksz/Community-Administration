import Link from "next/link";
import { AuthCard } from "@/components/auth-card";
import { AuthForm, Field } from "@/components/auth-form";
import { MIN_PASSWORD_LENGTH } from "@/lib/password";
import { signUp } from "./actions";

// Invite links carry the email and a token: /signup?email=ornek@gmail.com&token=…
export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; token?: string }>;
}) {
  const { email, token } = await searchParams;

  return (
    <AuthCard subtitle="Hesap oluştur">
      <AuthForm action={signUp} submitLabel="Hesap oluştur" pendingLabel="Oluşturuluyor…">
        {token && <input type="hidden" name="token" value={token} />}
        <Field label="Ad soyad" name="full_name" autoComplete="name" />
        <Field label="E-posta" name="email" type="email" autoComplete="email" defaultValue={email} />
        <Field
          label={`Şifre (en az ${MIN_PASSWORD_LENGTH} karakter)`}
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
        />
        <Field
          label="Şifre (tekrar)"
          name="confirm"
          type="password"
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
        />
      </AuthForm>

      <p className="text-center text-sm text-slate-600">
        Hesabın var mı?{" "}
        <Link href="/login" className="font-medium text-slate-900 underline">
          Giriş yap
        </Link>
      </p>
    </AuthCard>
  );
}
