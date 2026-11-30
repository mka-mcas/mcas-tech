"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  ResponsiveContainer, PieChart, Pie, Cell, Tooltip, BarChart, Bar,
  XAxis, YAxis, CartesianGrid
} from "recharts";

type Item = { label: string; count: number };
type GapSignal = { id: string; label: string; dimension: string; count: number };
type Findings = { total: number; expertise: Item[]; interests: Item[]; gapSignals: GapSignal[]; suppressedGapThemes: number; generatedAt: string };

const tabs = [
  { id: "overview", label: "Intelligence overview", code: "01" },
  { id: "capabilities", label: "Capability landscape", code: "02" },
  { id: "interests", label: "Research radar", code: "03" },
  { id: "outlook", label: "Strategic outlook", code: "04" },
];
const palette = ["#22d3ee", "#818cf8", "#34d399", "#fbbf24", "#f472b6", "#a78bfa", "#38bdf8", "#fb923c"];

function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-cyan-300/15 bg-slate-900/75 shadow-[0_0_35px_rgba(8,145,178,0.06)] ${className}`}>{children}</div>;
}
function SectionHeading({ eyebrow, title, note }: { eyebrow: string; title: string; note: string }) {
  return <div className="mb-6"><p className="font-mono text-[11px] uppercase tracking-[.24em] text-cyan-300">{eyebrow}</p><h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">{title}</h2><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-400">{note}</p></div>;
}
function Donut({ items, total, label }: { items: Item[]; total: number; label: string }) {
  const sum = items.reduce((n, x) => n + x.count, 0);
  if (!items.length) return <div className="grid min-h-64 place-items-center text-sm text-slate-500">No categories currently meet the reporting threshold.</div>;
  return <div className="grid items-center gap-6 md:grid-cols-[minmax(220px,.9fr)_1.1fr]">
    <div className="relative h-64">
      <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={items} dataKey="count" nameKey="label" innerRadius="63%" outerRadius="88%" paddingAngle={3} stroke="none">{items.map((x,i)=><Cell key={x.label} fill={palette[i % palette.length]} />)}</Pie><Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12, color: "#e2e8f0" }} formatter={(v) => [`${v} selections`, "Count"]} /></PieChart></ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><span className="font-mono text-4xl font-bold text-white">{sum}</span><span className="mt-1 text-[10px] uppercase tracking-[.2em] text-slate-400">total selections</span></div>
    </div>
    <div className="space-y-3">{items.map((item,i)=><div key={item.label} className="flex items-start gap-3"><span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-sm" style={{background:palette[i % palette.length]}}/><div className="min-w-0 flex-1"><div className="flex justify-between gap-3 text-sm"><span className="leading-5 text-slate-200">{item.label}</span><strong className="font-mono text-cyan-200">{item.count}</strong></div><div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full" style={{width:`${sum ? item.count / sum * 100 : 0}%`,background:palette[i % palette.length]}}/></div><p className="mt-1 text-right text-[11px] text-slate-500">{sum ? Math.round(item.count / sum * 100) : 0}% of {label.toLowerCase()} selections</p></div></div>)}</div>
    <p className="md:col-span-2 text-xs leading-5 text-slate-500">Share of recorded selections, not share of respondents. Participants could select more than one category; percentages therefore do not represent mutually exclusive groups.</p>
  </div>;
}
function SignalBars({ items, total }: { items: Item[]; total: number }) {
  if (!items.length) return <p className="py-12 text-center text-sm text-slate-500">No categories currently meet the reporting threshold.</p>;
  return <div className="h-[360px] w-full"><ResponsiveContainer width="100%" height="100%"><BarChart data={items} layout="vertical" margin={{top:8,right:28,left:12,bottom:8}}><CartesianGrid stroke="#1e293b" horizontal={false}/><XAxis type="number" allowDecimals={false} tick={{fill:"#94a3b8",fontSize:11}} axisLine={false} tickLine={false}/><YAxis type="category" dataKey="label" width={190} tick={{fill:"#cbd5e1",fontSize:11}} axisLine={false} tickLine={false}/><Tooltip cursor={{fill:"#164e63",opacity:.2}} contentStyle={{background:"#0f172a",border:"1px solid #334155",borderRadius:12}} formatter={(v)=>[`${v} of ${total} respondents`,"Selected"]}/><Bar dataKey="count" fill="#22d3ee" radius={[0,8,8,0]} maxBarSize={24}/></BarChart></ResponsiveContainer></div>;
}
export default function HubFindingsPage() {
  const [code,setCode]=useState("");
  const [findings,setFindings]=useState<Findings|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(false);
  const [refreshing,setRefreshing]=useState(false);
  const [activeTab,setActiveTab]=useState("overview");

  async function loadFindings(accessCode:string,mode:"open"|"refresh") {
    if(mode==="open") setLoading(true); else setRefreshing(true);
    setError("");
    try {
      const response=await fetch("/api/hub/findings",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","Cache-Control":"no-cache"},body:JSON.stringify({code:accessCode})});
      const result=await response.json();
      if(!response.ok) throw new Error(result.error||"Unable to load HUB Findings.");
      setFindings(result.findings);
    } catch(err) { setError(err instanceof Error?err.message:"Unable to load findings."); }
    finally { setLoading(false);setRefreshing(false); }
  }
  async function unlock(event:FormEvent<HTMLFormElement>) { event.preventDefault();await loadFindings(code,"open"); }
  const leadingExpertise=findings?.expertise[0];
  const leadingInterest=findings?.interests[0];
  const totalExpertise=useMemo(()=>findings?.expertise.reduce((n,x)=>n+x.count,0)??0,[findings]);
  const totalInterests=useMemo(()=>findings?.interests.reduce((n,x)=>n+x.count,0)??0,[findings]);
  const timestamp=findings?new Date(findings.generatedAt).toLocaleString("en-MY",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kuala_Lumpur"}):"";

  return <main className="relative min-h-screen overflow-hidden bg-[#050914] px-4 pb-24 pt-24 text-slate-100 sm:px-6">
    <div className="pointer-events-none absolute -top-40 right-[-8rem] h-[32rem] w-[32rem] rounded-full border border-cyan-400/10 shadow-[0_0_100px_rgba(6,182,212,.08)]"/><div className="pointer-events-none absolute left-[-12rem] top-[45rem] h-[28rem] w-[28rem] rounded-full border border-indigo-400/10"/>
    <div className="relative mx-auto max-w-7xl">
      <header className="relative overflow-hidden rounded-[2rem] border border-cyan-300/20 bg-[radial-gradient(ellipse_at_78%_10%,rgba(8,145,178,.22),transparent_38%),linear-gradient(135deg,#0c1728,#080d19_65%,#10152b)] p-6 sm:p-10">
        <div className="absolute right-8 top-8 hidden h-40 w-40 rounded-full border border-cyan-300/20 sm:block"><div className="absolute inset-4 rounded-full border border-indigo-300/20"/><div className="absolute inset-10 rounded-full border border-cyan-300/30"/><span className="absolute left-1/2 top-[-4px] h-2 w-2 rounded-full bg-cyan-300 shadow-[0_0_18px_#22d3ee]"/></div>
        <p className="font-mono text-[11px] uppercase tracking-[.28em] text-cyan-300">MIROS HUB CENTRE / INTELLIGENCE SYSTEM</p><h1 className="mt-4 text-4xl font-black tracking-tight text-white sm:text-5xl">HUB <span className="text-cyan-300">Findings</span></h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300 sm:text-base">A live, evidence-led view of our collective capabilities, research interests and opportunities for the Centre.</p>
        <div className="mt-6 flex flex-wrap gap-2 text-[10px] font-mono uppercase tracking-wider text-slate-300"><span className="rounded-full border border-cyan-300/20 bg-cyan-300/5 px-3 py-2">● Evidence-led</span><span className="rounded-full border border-indigo-300/20 bg-indigo-300/5 px-3 py-2">◈ Collective intelligence</span><span className="rounded-full border border-emerald-300/20 bg-emerald-300/5 px-3 py-2">↗ Future-facing</span></div>
      </header>

      {!findings&&<section className="mt-8 grid gap-6 md:grid-cols-[1.1fr_.9fr]"><Panel className="p-7 sm:p-9"><p className="font-mono text-xs uppercase tracking-[.2em] text-cyan-300">Collective intelligence</p><h2 className="mt-3 text-2xl font-bold text-white">See the Centre from a new perspective.</h2><p className="mt-3 max-w-xl text-sm leading-7 text-slate-400">Explore the aggregated staff capability survey. This dashboard is designed to reveal patterns, support constructive discussion and help identify practical opportunities — without exposing individual submissions.</p><div className="mt-7 grid grid-cols-2 gap-3">{["Participation pulse","Capability landscape","Research radar","Strategic outlook"].map((x,i)=><div key={x} className="rounded-xl border border-slate-700/70 bg-slate-950/60 p-4"><p className="font-mono text-xs text-cyan-300">0{i+1}</p><p className="mt-2 text-sm text-slate-200">{x}</p></div>)}</div></Panel><form onSubmit={unlock} className="self-center rounded-2xl border border-cyan-300/20 bg-slate-900/90 p-7"><p className="font-mono text-xs uppercase tracking-[.2em] text-slate-500">Restricted shared view</p><h2 className="mt-2 text-xl font-bold text-white">Unlock the intelligence</h2><label className="mb-2 mt-6 block text-sm text-slate-300" htmlFor="findings-code">HUB Findings access code</label><input id="findings-code" type="password" autoComplete="current-password" value={code} onChange={e=>setCode(e.target.value)} required className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-cyan-400"/>{error&&<p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}<button disabled={loading} className="mt-4 w-full rounded-xl bg-cyan-300 px-5 py-3 text-sm font-bold text-slate-950 transition hover:bg-cyan-200 disabled:opacity-50">{loading?"Connecting…":"Enter dashboard →"}</button><p className="mt-4 text-xs leading-5 text-slate-500">Aggregated patterns only. Individual submissions and verbatim answers are not displayed.</p></form></section>}

      {findings&&<><div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3"><p className="text-xs text-slate-400">DATA SNAPSHOT <span className="ml-2 font-mono text-slate-200">{timestamp} MYT</span></p><button type="button" onClick={()=>loadFindings(code,"refresh")} disabled={refreshing} className="rounded-lg border border-cyan-300/30 px-4 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-300/10 disabled:opacity-50">{refreshing?"Updating…":"↻ Refresh data"}</button></div>
        {error&&<p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}
        <nav aria-label="HUB Findings dashboard tabs" className="mt-5 grid grid-cols-2 gap-2 rounded-2xl border border-slate-800 bg-slate-900/80 p-2 lg:grid-cols-4">{tabs.map(tab=><button key={tab.id} type="button" onClick={()=>setActiveTab(tab.id)} aria-pressed={activeTab===tab.id} className={`rounded-xl px-3 py-3 text-left transition sm:px-4 ${activeTab===tab.id?"bg-cyan-300 text-slate-950 shadow-[0_0_24px_rgba(34,211,238,.18)]":"text-slate-300 hover:bg-slate-800"}`}><span className={`block font-mono text-[10px] ${activeTab===tab.id?"text-slate-700":"text-cyan-300"}`}>{tab.code} / HUB INTEL</span><span className="mt-1 block text-xs font-bold sm:text-sm">{tab.label}</span></button>)}</nav>

        {activeTab==="overview"&&<section className="pt-8"><SectionHeading eyebrow="01 / Situation report" title="The collective intelligence snapshot" note="A high-level view of participation and the strongest signals currently visible in the survey."/><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Panel className="p-5"><p className="text-xs uppercase tracking-wider text-slate-500">Responses received</p><p className="mt-3 text-5xl font-black text-white">{findings.total}<span className="ml-2 text-lg font-medium text-cyan-300">/ team</span></p><p className="mt-2 text-xs text-slate-500">Participation snapshot</p></Panel><Panel className="p-5"><p className="text-xs uppercase tracking-wider text-slate-500">Visible expertise themes</p><p className="mt-3 text-5xl font-black text-cyan-300">{findings.expertise.length}</p><p className="mt-2 text-xs text-slate-500">Categories meeting threshold</p></Panel><Panel className="p-5"><p className="text-xs uppercase tracking-wider text-slate-500">Visible interest themes</p><p className="mt-3 text-5xl font-black text-indigo-300">{findings.interests.length}</p><p className="mt-2 text-xs text-slate-500">Categories meeting threshold</p></Panel><Panel className="p-5"><p className="text-xs uppercase tracking-wider text-slate-500">Recorded selections</p><p className="mt-3 text-5xl font-black text-emerald-300">{totalExpertise+totalInterests}</p><p className="mt-2 text-xs text-slate-500">Across the two displayed dimensions</p></Panel></div>
          <div className="mt-5 grid gap-5 lg:grid-cols-[1.2fr_.8fr]"><Panel className="p-6"><p className="font-mono text-xs uppercase tracking-widest text-cyan-300">Signal strength / expertise</p><h3 className="mb-4 mt-2 text-lg font-bold text-white">Leading capability signals</h3><SignalBars items={findings.expertise.slice(0,5)} total={findings.total}/></Panel><Panel className="p-6"><p className="font-mono text-xs uppercase tracking-widest text-indigo-300">Signal strength / interests</p><h3 className="mt-2 text-lg font-bold text-white">Leading research direction</h3>{leadingInterest?<><p className="mt-8 text-2xl font-bold leading-snug text-white">{leadingInterest.label}</p><p className="mt-4 font-mono text-4xl text-indigo-300">{leadingInterest.count}<span className="ml-2 text-sm text-slate-500">of {findings.total} respondents</span></p><div className="mt-5 h-2 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-300" style={{width:`${leadingInterest.count/findings.total*100}%`}}/></div><p className="mt-2 text-xs text-slate-500">{Math.round(leadingInterest.count/findings.total*100)}% of respondents selected this visible theme</p></>:<p className="mt-8 text-sm text-slate-500">No visible theme yet.</p>}<div className="mt-8 rounded-xl border border-indigo-300/15 bg-indigo-300/5 p-4 text-xs leading-5 text-slate-400">These are descriptive survey signals, not a score of staff performance or Centre effectiveness.</div></Panel></div>
        </section>}

        {activeTab==="capabilities"&&<section className="pt-8"><SectionHeading eyebrow="02 / People & capability" title="Capability landscape" note="Explore the expertise respondents reported. Counts show how many people selected each theme; multiple selections are permitted."/><div className="grid gap-5 lg:grid-cols-[1.2fr_.8fr]"><Panel className="p-6"><p className="font-mono text-xs uppercase tracking-widest text-cyan-300">Capability distribution</p><h3 className="mb-4 mt-2 text-lg font-bold text-white">Expertise by reported theme</h3><SignalBars items={findings.expertise} total={findings.total}/></Panel><Panel className="p-6"><p className="font-mono text-xs uppercase tracking-widest text-cyan-300">Capability mix</p><h3 className="mt-2 text-lg font-bold text-white">Share of expertise selections</h3><Donut items={findings.expertise} total={findings.total} label="expertise"/></Panel></div><p className="mt-4 rounded-xl border border-amber-300/15 bg-amber-300/5 p-4 text-xs leading-5 text-amber-100/80">Interpretation note: reported expertise does not measure proficiency, years of experience or current workload. Categories with fewer than five selections are withheld to protect confidentiality.</p></section>}

        {activeTab==="interests"&&<section className="pt-8"><SectionHeading eyebrow="03 / Research direction" title="Research radar" note="A visual map of the research themes attracting interest across respondents. Use this as a starting point for discussion and collaboration."/><Panel className="p-6 sm:p-8"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-mono text-xs uppercase tracking-widest text-indigo-300">Interest constellation</p><h3 className="mt-2 text-xl font-bold text-white">Where curiosity is gathering</h3></div><span className="rounded-full border border-indigo-300/20 bg-indigo-300/5 px-3 py-1.5 text-xs text-indigo-200">{findings.interests.length} visible themes</span></div><div className="mt-5"><Donut items={findings.interests} total={findings.total} label="research interest"/></div></Panel><div className="mt-5 grid gap-3 sm:grid-cols-2">{findings.interests.slice(0,4).map((item,i)=><Panel key={item.label} className="flex items-center gap-4 p-5"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl font-mono text-sm font-bold" style={{background:`${palette[i%palette.length]}18`,color:palette[i%palette.length]}}>0{i+1}</span><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-white">{item.label}</p><p className="mt-1 text-xs text-slate-500">{item.count} respondents selected this theme</p></div><span className="font-mono text-xl text-cyan-200">{Math.round(item.count/findings.total*100)}%</span></Panel>)}</div><p className="mt-4 text-xs leading-5 text-slate-500">Percentages refer to respondents selecting each theme. As respondents may choose multiple interests, percentages can add up to more than 100%.</p></section>}

        {activeTab==="outlook"&&<section className="pt-8">
          <SectionHeading eyebrow="04 / From insight to action" title="Strategic outlook" note="Use the survey as a starting point for a practical conversation: understand what the Centre can build on, explore what may need strengthening, and agree what to do next."/>
          <Panel className="mb-5 overflow-hidden p-6 sm:p-8">
            <p className="font-mono text-xs uppercase tracking-widest text-cyan-300">Our shared destination</p>
            <h3 className="mt-3 text-2xl font-black text-white sm:text-3xl">Safer motorcycling.<br/><span className="text-cyan-300">Safer mobility. Safer roads.</span></h3>
            <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-300">The Centre can contribute by understanding road-user risks, developing practical solutions, evaluating whether they work and translating credible evidence into policy and practice.</p>
            <div className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[{n:"01",t:"Understand risk",d:"Identify who is at risk, why, when and under what conditions."},{n:"02",t:"Develop solutions",d:"Design interventions, tools, training and safer systems."},{n:"03",t:"Evaluate impact",d:"Test effectiveness, usability, safety outcomes and unintended effects."},{n:"04",t:"Influence practice",d:"Translate findings into standards, policy, programmes and public knowledge."}].map(x=><div key={x.n} className="rounded-xl border border-slate-700/70 bg-slate-950/60 p-4"><p className="font-mono text-xs text-cyan-300">{x.n} / OUTCOME</p><h4 className="mt-2 font-bold text-white">{x.t}</h4><p className="mt-2 text-xs leading-5 text-slate-400">{x.d}</p></div>)}</div>
          </Panel>
          <div className="grid gap-4 lg:grid-cols-3">
            <Panel className="p-6">
              <p className="font-mono text-xs uppercase tracking-widest text-cyan-300">01 / What do we know?</p>
              <h3 className="mt-3 text-xl font-bold text-white">Our current strengths and interests</h3>
              <p className="mt-3 text-sm leading-6 text-slate-400">The survey provides an initial picture of the expertise staff report and the areas they are interested in exploring.</p>
              <div className="mt-5 space-y-4">
                <div><p className="text-xs text-slate-500">Most selected visible expertise</p><p className="mt-1 text-sm font-semibold text-white">{leadingExpertise?.label??"No category currently meets the reporting threshold."}</p>{leadingExpertise&&<p className="mt-1 font-mono text-sm text-cyan-200">{leadingExpertise.count} of {findings.total} respondents</p>}</div>
                <div className="border-t border-slate-800 pt-4"><p className="text-xs text-slate-500">Most selected visible research interest</p><p className="mt-1 text-sm font-semibold text-white">{leadingInterest?.label??"No category currently meets the reporting threshold."}</p>{leadingInterest&&<p className="mt-1 font-mono text-sm text-indigo-200">{leadingInterest.count} of {findings.total} respondents</p>}</div>
              </div>
            </Panel>
            <Panel className="p-6">
              <p className="font-mono text-xs uppercase tracking-widest text-amber-300">02 / What do we need?</p>
              <h3 className="mt-3 text-xl font-bold text-white">Themes raised by staff</h3>
              <p className="mt-3 text-sm leading-6 text-slate-400">These broad themes were matched in open-text survey responses. They are discussion prompts, not confirmed gaps or ranked priorities.</p>
              {findings.gapSignals?.length ? <div className="mt-5 space-y-4">{findings.gapSignals.map(item=><div key={item.id}><div className="flex items-start justify-between gap-3"><p className="text-sm font-medium leading-5 text-slate-200">{item.label}</p><span className="shrink-0 font-mono text-sm text-amber-200">{item.count}/{findings.total}</span></div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-cyan-300" style={{width:(item.count/findings.total*100)+"%"}}/></div></div>)}</div> : <p className="mt-5 text-sm text-slate-400">No themes currently meet the minimum reporting threshold.</p>}
              <p className="mt-4 border-t border-slate-800 pt-4 text-xs leading-5 text-slate-500">Keyword-based exploratory grouping. Responses may match more than one theme. {findings.suppressedGapThemes} theme categories are withheld because fewer than five respondents matched them. Raw answers are not displayed.</p>
            </Panel>
            <Panel className="p-6">
              <p className="font-mono text-xs uppercase tracking-widest text-emerald-300">03 / What should we do?</p>
              <h3 className="mt-3 text-xl font-bold text-white">Turn findings into a work programme</h3>
              <p className="mt-3 text-sm leading-6 text-slate-400">Use the survey to inform a facilitated discussion, then validate priorities against national road safety needs, available evidence and delivery capacity.</p>
              <ol className="mt-5 space-y-4">
                <li className="flex gap-3"><span className="font-mono text-sm text-emerald-300">01</span><div><p className="text-sm font-semibold text-white">Validate</p><p className="mt-1 text-xs leading-5 text-slate-400">Review the themes with staff and clarify the context behind them.</p></div></li>
                <li className="flex gap-3"><span className="font-mono text-sm text-emerald-300">02</span><div><p className="text-sm font-semibold text-white">Align</p><p className="mt-1 text-xs leading-5 text-slate-400">Connect validated needs and capabilities to priority road safety challenges.</p></div></li>
                <li className="flex gap-3"><span className="font-mono text-sm text-emerald-300">03</span><div><p className="text-sm font-semibold text-white">Pilot</p><p className="mt-1 text-xs leading-5 text-slate-400">Select one or two achievable collaborative projects with clear outputs.</p></div></li>
                <li className="flex gap-3"><span className="font-mono text-sm text-emerald-300">04</span><div><p className="text-sm font-semibold text-white">Measure</p><p className="mt-1 text-xs leading-5 text-slate-400">Define indicators for evidence quality, implementation and road safety contribution.</p></div></li>
              </ol>
            </Panel>
          </div>
          <Panel className="mt-5 p-6 sm:p-8">
            <p className="font-mono text-xs uppercase tracking-widest text-cyan-300">Centre discussion</p>
            <h3 className="mt-2 text-xl font-bold text-white">Questions to take forward</h3>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">{["Which capabilities can be brought together to address a clearly defined road safety problem?","What skills, data, facilities or partnerships would be needed to strengthen the work?","Which small pilot could demonstrate value within the next 12 months?","How will we know whether the resulting work has made a meaningful difference?"].map((q,i)=><div key={q} className="flex gap-3 rounded-xl border border-slate-700/70 bg-slate-950/40 p-4"><span className="font-mono text-sm text-cyan-300">0{i+1}</span><p className="text-sm leading-6 text-slate-300">{q}</p></div>)}</div>
            <p className="mt-6 border-t border-slate-800 pt-4 text-xs leading-5 text-slate-500">Interpretation boundary: this dashboard summarises seven survey responses. It does not represent non-respondents, establish institutional deficiencies, measure the severity or prevalence of national road safety problems, or validate research priorities. Theme matching is provisional and should be checked with staff before decisions are made.</p>
          </Panel>
        </section>}
        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 pt-6"><p className="text-xs text-slate-500">HUB CENTRE / Aggregated survey intelligence / Confidentiality threshold: n ≥ 5</p><button onClick={()=>{setFindings(null);setCode("");setActiveTab("overview");}} className="text-sm text-slate-400 underline underline-offset-4 hover:text-white">Lock dashboard</button></div>
      </>}
    </div>
  </main>;
}
