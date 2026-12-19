"use client";

import { startTransition, useActionState, useRef, type ReactNode } from "react";
import { adminMessage } from "@/lib/messages";

export const ACTION_SUCCESS = "action-success";

export type ActionState ={ ok?: boolean; error?: string; tempPassword?: string };
type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;

// Small inline form for site actions: runs the server action and shows the
// result next to the button. `confirmText` asks before destructive actions.
// Typed values stay in the form when the action fails; `resetOnSuccess`
// clears them after a successful add.
export function ActionForm({
  action,
  children,
  submitLabel,
  confirmText,
  danger = false,
  resetOnSuccess = false,
  className = "flex flex-wrap items-center gap-2",
}: {
  action: Action;
  children?: ReactNode;
  submitLabel: string;
  confirmText?: string;
  danger?: boolean;
  resetOnSuccess?: boolean;
  className?: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState(async (prev: ActionState, formData: FormData) => {
    const result = await action(prev, formData);
    if (result.ok && resetOnSuccess) formRef.current?.reset();
    // Lets a surrounding <Modal> close itself after a successful save.
    if (result.ok) formRef.current?.dispatchEvent(new Event(ACTION_SUCCESS, { bubbles: true }));
    return result;
  }, {});

  return (
    <form
      ref={formRef}
      onSubmit={(e) => {
        e.preventDefault();
        if (confirmText && !window.confirm(confirmText)) return;
        const formData = new FormData(e.currentTarget);
        startTransition(() => formAction(formData));
      }}
      className={className}
    >
      {children}
      <span className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={pending}
          className={`rounded-lg border px-3 py-1.5 text-sm disabled:opacity-60 ${
            danger
              ? "border-red-300 text-red-700 hover:bg-red-50"
              : "border-brand-600 bg-brand-600 font-medium text-white hover:bg-brand-700"
          }`}
        >
          {pending ? "…" : submitLabel}
        </button>
        {state.tempPassword && (
          <span className="rounded bg-amber-50 px-2 py-1 text-sm text-amber-900">
            Geçici şifre: <code className="font-semibold">{state.tempPassword}</code> — kişiye
            ilet, ilk girişte değiştirecek.
          </span>
        )}
        {!state.tempPassword && (state.ok || state.error) && (
          <span role="status" className={`text-sm ${state.error ? "text-red-700" : "text-green-700"}`}>
            {adminMessage(state.error ?? "saved")}
          </span>
        )}
      </span>
    </form>
  );
}

export const inputClass =
  "rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm outline-none focus:border-brand-500";
