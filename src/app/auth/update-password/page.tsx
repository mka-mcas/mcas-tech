'use client';

import { useState } from 'react';
import { createClient } from '@supabase/supabase-js';

export default function UpdatePasswordPage() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    if (password.length < 8) {
      setMessage('Please use a password with at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setMessage('The passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!url || !key) throw new Error('Authentication is not configured.');
      const supabase = createClient(url, key);
      const { error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setMessage('Your password has been updated. You can now sign in.');
      await supabase.auth.signOut();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to update password. Please request a new recovery email.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#060911] text-zinc-100 flex items-center justify-center p-6">
      <section className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-8 shadow-2xl">
        <p className="text-xs font-mono uppercase tracking-widest text-sky-400">MCAS account recovery</p>
        <h1 className="mt-2 text-2xl font-bold">Set a new password</h1>
        <p className="mt-2 text-sm text-zinc-400">Enter and confirm your new password below.</p>
        {message && <div className="mt-5 rounded-lg border border-zinc-700 bg-zinc-950 p-3 text-sm">{message}</div>}
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <label className="block text-sm text-zinc-300">New password
            <input type="password" autoComplete="new-password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} className="mt-2 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-white outline-none focus:border-sky-500" />
          </label>
          <label className="block text-sm text-zinc-300">Confirm new password
            <input type="password" autoComplete="new-password" required minLength={8} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} className="mt-2 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-white outline-none focus:border-sky-500" />
          </label>
          <button disabled={busy} className="w-full rounded-xl bg-sky-500 px-4 py-3 text-sm font-bold text-black disabled:opacity-50">{busy ? 'Updating…' : 'Update password'}</button>
        </form>
        <a href="/auth/login" className="mt-5 inline-block text-sm text-sky-400 hover:underline">Return to sign in</a>
      </section>
    </main>
  );
}
