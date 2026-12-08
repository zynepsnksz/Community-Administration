"use client";

import { useActionState, type ReactNode } from "react";
import { authMessage } from "@/lib/messages";
import type { FormState } from "@/app/login/actions";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

// Shared form shell for login, sign-up and password change: runs the server
// action and shows its error as a Turkish message.
export function AuthForm({
  action,
  submitLabel,
  pendingLabel = "Gönderiliyor…",
  variant = "primary",
  children,
}: {
  action: Action;
  submitLabel: string;
  pendingLabel?: string;
  variant?: "primary" | "secondary";
  children: ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const message = authMessage(state.error);

  return (
    <form action={formAction} className="space-y-3">
      {message && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {message}
        </p>
      )}
      {children}
      <button
        type="submit"
        disabled={pending}
        className={
          variant === "primary"
            ? "w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-60"
            : "w-full rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50 disabled:opacity-60"
        }
      >
        {pending ? pendingLabel : submitLabel}
      </button>
    </form>
  );
}

export function Field({
  label,
  name,
  type = "text",
  autoComplete,
  required = true,
  minLength,
  defaultValue,
}: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  required?: boolean;
  minLength?: number;
  defaultValue?: string;
}) {
  return (
    <label className="block space-y-1 text-sm">
      <span className="font-medium text-slate-700">{label}</span>
      <input
        name={name}
        type={type}
        autoComplete={autoComplete}
        required={required}
        minLength={minLength}
        defaultValue={defaultValue}
        className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
      />
    </label>
  );
}
