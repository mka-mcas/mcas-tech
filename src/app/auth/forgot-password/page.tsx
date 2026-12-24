'use client';

import { useState } from 'react';
import { createClient } from '@supabase/supabase-js';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('mka@mcas-tech.org');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setBusy(true);
    try {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!url || !key) throw new Error('Authentication is not configured.');
      const supabase = createClient(url, key);
      const redirectTo = `${window.location.origin}/auth/update-password`;
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
      if (error) throw error;
      setMessage('If this email belongs to an account, a recovery link has been sent. Check your inbox and spam folder.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to send a recovery email.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#060911] text-zinc-100 flex items-center justify-center p-6">
      <section className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-8 shadow-2xl">
        <p className="text-xs font-mono uppercase tracking-widest text-sky-400">MCAS account recovery</p>
        <h1 className="mt-2 text-2xl font-bold">Forgot your password?</h1>
        <p className="mt-2 text-sm text-zinc-400">We'll send a secure recovery link to your registered email address.</p>
        {message && <div className="mt-5 rounded-lg border border-zinc-700 bg-zinc-950 p-3 text-sm">{message}</div>}
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <label className="block text-sm text-zinc-300">Registered email
            <input type="email" required value={email} onChange={e => setEmail(e.target.value)} className="mt-2 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-white outline-none focus:border-sky-500" />
          </label>
          <button disabled={busy} className="w-full rounded-xl bg-sky-500 px-4 py-3 text-sm font-bold text-black disabled:opacity-50">{busy ? 'Sending…' : 'Send recovery link'}</button>
        </form>
        <a href="/auth/login" className="mt-5 inline-block text-sm text-sky-400 hover:underline">Return to sign in</a>
      </section>
    </main>
  );
}
