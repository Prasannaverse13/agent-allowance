"use client";
import { X } from "lucide-react";
import { useEffect, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";

const TONES = {
  cta: "bg-cta border-ink text-ink hover:bg-[#ffc400]",
  ink: "bg-ink border-ink text-paper hover:bg-[#333]",
  plain: "bg-paper border-ink text-ink hover:bg-floor",
  danger: "bg-paper border-blocked text-blocked hover:bg-blocked hover:text-paper",
} as const;

export function Button({ tone = "plain", size = "md", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: keyof typeof TONES; size?: "md" | "lg" }) {
  const box = size === "lg" ? "h-14 px-7 text-lg" : "h-11 px-5 text-base";
  return (
    <button
      type="button" {...props}
      className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-full border-2 font-semibold whitespace-nowrap transition-[background-color,color,transform,opacity] duration-150 ease-out active:scale-[0.97] disabled:opacity-50 disabled:active:scale-100 ${box} ${TONES[tone]} ${className}`}
    />
  );
}

export function Field({ label, hint, unit, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; unit?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block font-semibold">{label}</span>
      <span className="relative block">
        <input {...props} className="h-12 w-full rounded-xl border-2 border-ink bg-paper px-4 text-lg tabular-nums placeholder:text-copy" />
        {unit && <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-copy">{unit}</span>}
      </span>
      {hint && <span className="mt-1 block text-sm text-copy">{hint}</span>}
    </label>
  );
}

export function Dialog({ open, onClose, title, wide, children }: { open: boolean; onClose: () => void; title: string; wide?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref} aria-label={title} onClose={onClose} className="dialog" style={wide ? { width: "min(60rem, calc(100vw - 2rem))" } : undefined}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
    >
      <div className="p-6 sm:p-7">
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 className="text-3xl leading-none font-semibold">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="-m-2 rounded-full p-2 hover:bg-floor"><X size={22} /></button>
        </div>
        {open && children}
      </div>
    </dialog>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return children ? <p role="alert" className="font-medium text-blocked">{children}</p> : null;
}

export function ExternalLink({ href, children, className = "" }: { href: string; children: ReactNode; className?: string }) {
  return <a href={href} target="_blank" rel="noreferrer" className={`underline decoration-2 underline-offset-4 hover:decoration-cta ${className}`}>{children}</a>;
}

export function Spinner({ size = 18 }: { size?: number }) {
  return <span aria-hidden className="inline-block animate-spin rounded-full border-2 border-current border-r-transparent" style={{ width: size, height: size }} />;
}

/** A coin going into a slot. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <path d="M6.5 17a9.5 9.5 0 0 1 19 0Z" fill="#ffd02e" stroke="#141414" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M3 17h26v7a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z" fill="#141414" stroke="#141414" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M9 22.5h14" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
