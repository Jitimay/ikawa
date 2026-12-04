'use client';

import { useEffect, useRef } from 'react';
import { useFormStatus } from 'react-dom';

export function Submit({ children, busy }: { children: string; busy: string }) {
  const { pending } = useFormStatus();
  return <button disabled={pending}>{pending ? busy : children}</button>;
}

export function Print({ label }: { label: string }) {
  return <button type="button" onClick={() => window.print()}>{label}</button>;
}

export function Scan({ action, code, button, busy }: {
  action: (data: FormData) => Promise<void>; code: string; button: string; busy: string;
}) {
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const secret = window.location.hash.slice(1);
    if (!/^[a-f0-9]{32}$/.test(secret) || !input.current) return;
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    input.current.value = secret;
    form.current?.requestSubmit();
  }, []);
  return <form ref={form} action={action}>
    <label>{code}<input ref={input} name="code" required minLength={32} maxLength={32}
      pattern="[a-fA-F0-9]{32}" spellCheck={false} autoCapitalize="none" autoComplete="off" /></label>
    <Submit busy={busy}>{button}</Submit>
  </form>;
}
