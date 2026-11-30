import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: { code?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Enter the shared access code." }, { status: 400 }); }
  const expected = process.env.HUB_FINDINGS_ACCESS_CODE;
  if (!expected) return NextResponse.json({ error: "HUB Findings has not been configured yet." }, { status: 503 });
  const supplied = (body.code ?? "").trim().replace(/^#/, "").toLowerCase();
  if (!supplied || supplied !== expected.trim().replace(/^#/, "").toLowerCase()) {
    return NextResponse.json({ error: "That access code is not recognised." }, { status: 403 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return NextResponse.json({ error: "The findings service is not configured." }, { status: 503 });
  const db = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data, error } = await db.from("hub_capability_submissions").select("expertise,research_interests,research_gaps,national_problem,road_safety_contribution,underused_skills,support_needed,emerging_areas,project_ideas");
  if (error) return NextResponse.json({ error: "Shared findings could not be loaded." }, { status: 500 });
  const rows = data ?? [];
  const tally = (key: "expertise" | "research_interests") => {
    const counts = new Map<string, number>();
    rows.forEach(row => (row[key] ?? []).forEach((value: string) => counts.set(value, (counts.get(value) ?? 0) + 1)));
    return [...counts.entries()].filter(([, count]) => count >= 5).sort((a,b)=>b[1]-a[1]).map(([label,count])=>({label,count}));
  };
  const gapThemes = [
    { id: "human", label: "Road users & human factors", dimension: "Road-safety research signal", terms: /\b(rider|motorcycl|driver|behavio(u)?r|fatigue|tired|distract|attention|perception|hazard|competenc|training|helmet|young|novice|vulnerable road user)\b/i },
    { id: "vehicle", label: "Motorcycle & vehicle technology", dimension: "Road-safety research signal", terms: /\b(motorcycle safety technology|collision warn|adas|vehicle technolog|connected vehicle|automated vehicle|automation|sensing|telematic|in-vehicle|micromobility)\b/i },
    { id: "infrastructure", label: "Infrastructure & road environment", dimension: "Road-safety research signal", terms: /\b(infrastructure|road design|road condition|forgiving road|blackspot|black spot|hazardous location|traffic environment|lighting|signage|intersection|work zone)\b/i },
    { id: "system", label: "Enforcement, licensing & policy", dimension: "Road-safety research signal", terms: /\b(enforcement|compliance|deterrence|licens|regulation|policy|legislation|law|inspection|roadworthiness|governance)\b/i },
    { id: "evidence", label: "Evidence, data & impact evaluation", dimension: "Research-system signal", terms: /\b(data|database|evidence|research gap|evaluation|impact|effectiveness|causation|exposure|predictive|analytics|longitudinal|monitoring|measurement|methodolog|validation)\b/i },
    { id: "capability", label: "Research capability & resources", dimension: "Organisational capability signal", terms: /\b(training|capacity|capability|skill|expertise|equipment|facilit|funding|budget|resource|partnership|collaboration|mentoring|software|research time|workload)\b/i },
  ];
  const gapFields = ["research_gaps","national_problem","road_safety_contribution","underused_skills","support_needed","emerging_areas","project_ideas"] as const;
  const gapSignals = gapThemes.map(theme => {
    const count = rows.filter(row => gapFields.some(field => {
      const value = row[field];
      return typeof value === "string" && theme.terms.test(value);
    })).length;
    return { id: theme.id, label: theme.label, dimension: theme.dimension, count };
  }).filter(theme => theme.count >= 5).sort((a,b) => b.count-a.count);
  const suppressedGapThemes = gapThemes.length - gapSignals.length;
  return NextResponse.json({ findings: { total: rows.length, expertise: tally("expertise"), interests: tally("research_interests"), gapSignals, suppressedGapThemes, generatedAt: new Date().toISOString() } }, { headers: { "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate", Pragma: "no-cache", Expires: "0", Vary: "Authorization" } });
}
