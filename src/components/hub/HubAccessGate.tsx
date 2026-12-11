"use client";

import { useState, type FormEvent, type ReactNode } from "react";

type Item = { label: string; count: number };
export type HubFindings = {
  total: number;
  expertise: Item[];
  interests: Item[];
  gapSignals: { id: string; label: string; dimension: string; count: number }[];
  suppressedGapThemes: number;
  generatedAt: string;
};
export default function HubAccessGate({ children }: { children: (data: HubFindings) => ReactNode }) {
  const [code,setCode]=useState("");
  const [data,setData]=useState<HubFindings|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(false);
  async function unlock(e:FormEvent) {
    e.preventDefault(); setLoading(true); setError("");
    try {
      const res=await fetch("/api/hub/findings",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","Cache-Control":"no-cache"},body:JSON.stringify({code})});
      const body=await res.json();
      if(!res.ok) throw new Error(body.error||"Unable to unlock HUB intelligence.");
      setData(body.findings);
    } catch(err) { setError(err instanceof Error?err.message:"Unable to load data."); }
    finally { setLoading(false); }
  }
  if(data) return <>{children(data)}</>;
  return <main className="min-h-[75vh] bg-[#070d19] px-5 py-20 text-slate-100"><div className="mx-auto max-w-xl rounded-3xl border border-cyan-300/20 bg-slate-900 p-8 shadow-2xl"><p className="font-mono text-xs tracking-[.25em] text-cyan-300">MIROS HUB / RESTRICTED INTELLIGENCE</p><h1 className="mt-3 text-3xl font-bold">Shared access required</h1><p className="mt-3 text-sm leading-6 text-slate-400">This page uses the same HUB shared access code as HUB Findings. Only aggregated survey results are displayed; individual submissions and raw answers are not exposed.</p><form onSubmit={unlock} className="mt-7"><label htmlFor="hub-code" className="mb-2 block text-sm text-slate-300">HUB access code</label><input id="hub-code" type="password" autoComplete="current-password" required value={code} onChange={e=>setCode(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-cyan-300"/>{error&&<p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}<button disabled={loading} className="mt-4 w-full rounded-xl bg-cyan-300 px-5 py-3 font-bold text-slate-950 disabled:opacity-50">{loading?"Verifying…":"Unlock HUB intelligence →"}</button></form><p className="mt-5 text-xs text-slate-500">Access is validated by the existing HUB Findings service. The code is not stored in the page.</p></div></main>;
}
