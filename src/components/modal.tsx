"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { ACTION_SUCCESS } from "@/components/action-form";

// A button that opens a small window with a form inside. The window closes
// with ✕, Esc, a click outside it, or after the form inside saves.
export function Modal({
  label,
  title,
  children,
  variant = "secondary",
}: {
  label: ReactNode;
  title: string;
  children: ReactNode;
  variant?: "primary" | "secondary" | "link" | "row";
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const close = () => dialog.close();
    dialog.addEventListener(ACTION_SUCCESS, close);
    return () => dialog.removeEventListener(ACTION_SUCCESS, close);
  }, []);

  const buttonClass = {
    primary: "rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-700",
    secondary: "rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50",
    link: "text-sm text-slate-500 hover:text-slate-900",
    row: "flex w-full min-w-0 items-center gap-3 px-3 py-2.5 text-left hover:bg-slate-50",
  }[variant];

  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()} className={buttonClass}>
        {label}
      </button>
      <dialog
        ref={ref}
        onClick={(e) => {
          if (e.target === ref.current) ref.current.close();
        }}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(32rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-2xl p-0 shadow-xl backdrop:bg-slate-900/40"
      >
        <div className="space-y-4 p-5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold">{title}</h2>
            <button
              type="button"
              onClick={() => ref.current?.close()}
              aria-label="Kapat"
              className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100"
            >
              ✕
            </button>
          </div>
          {children}
        </div>
      </dialog>
    </>
  );
}
