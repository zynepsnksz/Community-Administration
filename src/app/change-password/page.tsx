import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth-card";
import { AuthForm, Field } from "@/components/auth-form";
import { getUserForPasswordChange } from "@/lib/auth";
import { MIN_PASSWORD_LENGTH } from "@/lib/password";
import { changePassword } from "./actions";

export default async function ChangePasswordPage() {
  const { user, status } = await getUserForPasswordChange();
  // Only users with a temporary password need this page for now.
  if (status !== "must_change_password") redirect("/");

  return (
    <AuthCard subtitle="Yeni şifre belirle">
      <p className="text-sm text-slate-600">
        Merhaba {user.full_name || user.email}. Geçici şifreyle giriş yaptın; devam etmek
        için kendi şifreni belirle.
      </p>

      <AuthForm action={changePassword} submitLabel="Şifreyi kaydet" pendingLabel="Kaydediliyor…">
        <Field
          label={`Yeni şifre (en az ${MIN_PASSWORD_LENGTH} karakter)`}
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
        />
        <Field
          label="Yeni şifre (tekrar)"
          name="confirm"
          type="password"
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
        />
      </AuthForm>

      <form action="/auth/signout" method="post" className="text-center">
        <button type="submit" className="text-sm text-slate-500 underline">
          Çıkış yap
        </button>
      </form>
    </AuthCard>
  );
}
