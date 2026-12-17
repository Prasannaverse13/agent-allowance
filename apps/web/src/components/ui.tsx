"use client";
/** Plain building blocks. Restyle the whole app by changing this file. */
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

export function Button({ tone = "default", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "default" | "danger" }) {
  const color = tone === "danger" ? "border-red-700 text-red-700" : "border-neutral-800";
  return <button type="button" {...props} className={`rounded border px-3 py-1 disabled:opacity-50 ${color}`} />;
}

export function Field({ label, hint, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <label className="block">
      <span className="block text-sm">{label}</span>
      <input {...props} className="w-full rounded border border-neutral-400 px-2 py-1" />
      {hint && <span className="text-xs text-neutral-600">{hint}</span>}
    </label>
  );
}

export function Section({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-neutral-300 py-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return children ? <p role="alert" className="text-sm text-red-700">{children}</p> : null;
}

export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noreferrer" className="underline">{children}</a>;
}
