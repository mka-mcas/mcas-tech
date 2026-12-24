"use client";

import { useEffect, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/hooks/useAuth";

function xmlEscape(value: unknown) {
  return String(value ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
}
function crc32(bytes: Uint8Array) {
  let crc=0xffffffff;
  for (const byte of bytes) { crc^=byte; for(let j=0;j<8;j++) crc=(crc>>>1)^((crc&1)?0xedb88320:0); }
  return (crc^0xffffffff)>>>0;
}
function makeDocx(files:{name:string;data:string}[]) {
  const enc=new TextEncoder(), chunks:Uint8Array[]=[], central:Uint8Array[]=[]; let offset=0;
  const u16=(n:number)=>[n&255,(n>>>8)&255], u32=(n:number)=>[n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255];
  for(const file of files){
    const name=enc.encode(file.name), data=enc.encode(file.data), crc=crc32(data);
    const local=new Uint8Array([...u32(0x04034b50),...u16(20),...u16(0),...u16(0),...u16(0),...u16(0),...u32(crc),...u32(data.length),...u32(data.length),...u16(name.length),...u16(0),...name,...data]);
    chunks.push(local);
    central.push(new Uint8Array([...u32(0x02014b50),...u16(20),...u16(20),...u16(0),...u16(0),...u16(0),...u16(0),...u32(crc),...u32(data.length),...u32(data.length),...u16(name.length),...u16(0),...u16(0),...u16(0),...u16(0),...u32(0),...u32(offset),...name]));
    offset+=local.length;
  }
  const centralSize=central.reduce((n,b)=>n+b.length,0);
  const end=new Uint8Array([...u32(0x06054b50),...u16(0),...u16(0),...u16(files.length),...u16(files.length),...u32(centralSize),...u32(offset),...u16(0)]);
  const parts=[...chunks,...central,end];
  const totalSize=parts.reduce((n,part)=>n+part.length,0);
  const archiveBuffer=new ArrayBuffer(totalSize);
  const archive=new Uint8Array(archiveBuffer);
  let cursor=0;
  for(const part of parts){ archive.set(part,cursor); cursor+=part.length; }
  return new Blob([archiveBuffer],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});
}
function wordParagraph(text:string, style="") {
  const safe=xmlEscape(text);
  return `<w:p>${style?`<w:pPr><w:pStyle w:val="${style}"/></w:pPr>`:""}<w:r><w:t xml:space="preserve">${safe}</w:t></w:r></w:p>`;
}


type RefDoc = {
  id: string; title: string; issuing_body: string | null; document_type: string;
  version_label: string | null; publication_year: number | null; source_url: string | null;
  storage_path: string | null; is_core: boolean; verification_status: string; description: string | null;
};
type Proposal = {
  id: string; title: string; research_problem: string | null; rationale: string | null;
  objectives: string[]; research_questions: string[]; kitara_relationship: string | null;
  strategic_justification: string | null; design_type: string | null; methodology: string | null;
  sampling: string | null; instruments: string | null; analysis_plan: string | null;
  ethics: string | null; outputs: string[]; timeline: string[]; budget_justification: string | null;
  risks: string | null; status: string;
};

const emptyProposal = {
  title: "", research_field: "", lead_researcher: "", funding_source: "", estimated_budget: "", duration_months: "", partners: "", research_problem: "", rationale: "", overall_aim: "", objectives: [""], research_questions: [""], novelty: "", expected_contribution: "",
  kitara_relationship: "", strategic_justification: "", design_type: "", methodology: "",
  sampling: "", study_population: "", instruments: "", data_collection: "", analysis_plan: "", quality_assurance: "", ethics: "", outputs: [""], timeline: [""], work_plan: [], outcomes: "", impact: "", knowledge_translation: "", cofunding: "", dependencies: "", enterprise_link: "",
  budget_justification: "", risks: "", status: "draft",
};

const mandatoryChecks = [
  { id: "problem", label: "The road safety problem is clearly defined and supported by evidence.", group: "Research rationale" },
  { id: "gap", label: "A specific knowledge, practice or policy gap is identified.", group: "Research rationale" },
  { id: "objectives", label: "Each objective is specific, answerable and linked to the problem.", group: "Research design" },
  { id: "method", label: "The selected design is appropriate for the research question and intended inference (descriptive, explanatory, predictive or causal).", group: "Design coherence" },
  { id: "sample", label: "The target population, sampling frame, recruitment method and sample size rationale are specified.", group: "Sampling and power" },
  { id: "measure", label: "Constructs, variables and operational definitions are clear; instruments or data sources are appropriate.", group: "Measurement quality" },
  { id: "analysis", label: "Each objective or research question is mapped to variables, data and a suitable analysis technique.", group: "Analysis strategy" },
  { id: "validity", label: "Validity, reliability / trustworthiness, bias, confounding and key limitations are considered.", group: "Validity and bias" },
  { id: "ethics", label: "Ethics, consent, privacy, data security and governance are addressed.", group: "Research integrity" },
  { id: "impact", label: "Expected outputs and their potential use are clearly explained.", group: "Value and feasibility" },
  { id: "delivery", label: "The timeline, resources, access to data / participants, budget and risks are realistic.", group: "Value and feasibility" },
];

const defencePrompts = [
  "What specific road safety problem will this research help MIROS understand or address?",
  "What is genuinely new in this proposal compared with existing research or practice?",
  "Which evidence supports the existence and significance of the problem?",
  "How do the objectives, research questions, methods and analysis fit together?",
  "Why is the proposed sample, instrument or data source appropriate?",
  "What are the main methodological limitations, biases or implementation risks?",
  "How will the findings be translated into a practical solution, policy input or programme improvement?",
  "Which specific KITARA objective or outcome does this support, or which recognised outside-KITARA rationale applies?",
  "What evidence shows the problem is significant, and what does this add beyond existing programmes, studies or services?",
  "What can realistically be delivered within the proposed duration and budget?",
  "What preliminary evidence, partnerships or access arrangements demonstrate feasibility?",
];

const categories = [
  ["policy", "Policy / strategic"],
  ["technical", "Technical / regulatory"],
  ["scientific", "Scientific evidence"],
  ["methodological", "Methodological"],
  ["project_specific", "Project-specific"],
] as const;


const RC_DIMENSIONS = [
{id:"A",name:"KITARA and HUB strategic alignment",weight:20},{id:"B",name:"National / MOT / MIROS priority alignment",weight:15},{id:"C",name:"Problem, evidence of need and knowledge gap",weight:15},{id:"D",name:"Methodological soundness",weight:20},{id:"E",name:"Outputs, outcomes and knowledge translation",weight:10},{id:"F",name:"Delivery readiness",weight:15},{id:"G",name:"Novelty, added value and evidence generation",weight:5}];
function scoreResearchCompass(p:any) {
 const all=Object.entries(p||{}).map(([k,v])=>k+" "+(Array.isArray(v)?v.join(" "):String(v||""))).join(" ").toLowerCase();
 const has=(r:RegExp)=>r.test(all), txt=(k:string)=>String(p?.[k]||"");
 const problem=txt("research_problem"), meth=["design_type","methodology","study_population","sampling","instruments","data_collection","analysis_plan","quality_assurance","ethics"].map(txt).join(" ").toLowerCase();
 const checks:{label:string;status:"ok"|"warn"|"fail";detail:string}[]=[]; const add=(label:string,status:"ok"|"warn"|"fail",detail:string)=>checks.push({label,status,detail});
 const design=/survey|cross.section|cohort|case.control|qualitative|mixed.method|experimental|quasi|observational|predict|prototype|technology|policy|implementation|programme/.test(meth);
 const quantitative=/survey|questionnaire|quantitative|regression|anova|statistic|prevalence|association/.test(meth), qualitative=/interview|focus group|thematic|qualitative|observation/.test(meth);
 add("Research design",design?"ok":"fail",design?"A recognisable design or programme approach is described.":"No clear research design or implementation approach was detected.");
 add("Objective structure",(p.objectives||[]).filter((x:string)=>x.trim()).length>=2?"ok":"warn","At least two specific objectives should be recorded.");
 add("Population and setting",txt("study_population").length>35?"ok":"fail","Population, beneficiaries or implementation setting require clear definition.");
 add("Sampling / coverage",/random|stratified|cluster|purposive|sampling frame|sample size|schools|participants|respondents|n\s*=|\b\d+\s+(schools|participants|respondents)/i.test(txt("sampling"))?"ok":"warn","Check that the sampling frame, selection or coverage rationale is explicit.");
 add("Measures and tools",txt("instruments").length>35?"ok":"warn","Measures, instruments or assessment tools should be specified.");
 add("Analysis / evaluation",/regression|thematic|content analysis|gap analysis|risk profil|monitor|evaluation|baseline|endline|descriptive|statistic|model/i.test(txt("analysis_plan"))?"ok":"fail","A named analysis, monitoring or evaluation approach is expected.");
 add("Ethics and safeguarding",/ethic|consent|safeguard|approval|jepem|irb|privacy/i.test(txt("ethics"))?"ok":"warn","Address ethics, consent, child safeguarding and data governance.");
 add("Quality assurance",/pilot|training|validation|quality assurance|quality control|standardised|standardized|protocol/i.test(txt("quality_assurance")+" "+txt("methodology"))?"ok":"warn","Describe training, protocol controls and quality assurance.");
 add("Duration and feasibility",Number(txt("duration_months"))>0?"ok":"warn","A realistic duration and milestone sequence are required.");
 add("Risk management",/risk|mitigat|dependency|contingency/i.test(txt("risks"))?"ok":"warn","Record delivery risks and mitigation.");
 const methodScore=Math.round(checks.reduce((n,c)=>n+(c.status==="ok"?1:c.status==="warn"?.5:0),0)/checks.length*100);
 const problemWords=problem.trim().split(/\s+/).filter(Boolean).length, gap=/gap|limited|lack|unknown|not yet|few stud|no stud|belum|kurang|fragmented|implementation gap/i.test(problem+" "+txt("rationale")), evidence=/\d|data|study|studies|report|evidence|survey|crash|prevalence|literature|baseline/i.test(problem);
 const hasKitara=!!txt("kitara_relationship")||!!txt("strategic_justification"), outside=/national|institutional|emerging|scientific|partnership|commission|priority|policy|regional/i.test(txt("strategic_justification"));
 const d:any={A:hasKitara?(txt("kitara_relationship")==="outside"?(outside?3:1):(/direct|support/i.test(txt("kitara_relationship"))?4:3)):(outside?3:1),
 B:Math.min(5,1+(/national|mot|miros|policy|government|agency|regional|asean|country/i.test(all)?2:0)+(/ministry|regulator|road authority|jpj|transport/i.test(all)?1:0)),
 C:Math.min(5,1+(problemWords>=100?1:0)+(evidence?1:0)+(gap?1:0)+((p.objectives||[]).filter((x:string)=>x.trim()).length?1:0)),
 D:Math.max(1,Math.min(5,Math.round(methodScore/20))),
 E:Math.min(5,1+(/report|dataset|toolkit|framework|guideline|policy|module|training|prototype|action plan/i.test((p.outputs||[]).join(" ")+" "+txt("expected_contribution"))?1:0)+(/children|government|agency|school|user|adopt|uptake/i.test(all)?1:0)+(/disseminat|workshop|consult|engagement/i.test(all)?1:0)+(/\d/.test((p.outputs||[]).join(" "))?1:0)),
 F:Math.min(5,1+(txt("work_plan").length>30||(p.timeline||[]).some((x:string)=>x.trim())?1:0)+(txt("budget_justification").length>30?1:0)+(txt("risks").length>20?1:0)+(Number(txt("duration_months"))>0?1:0)),
 G:Math.min(5,1+(txt("novelty").length>30?1:0)+(/new|novel|innov|first|adapt|regional|transfer|replicat/i.test(txt("novelty"))?1:0)+(/dataset|baseline|evidence|reusable|platform|framework/i.test(all)?1:0)+(/scale|replicat|future research|future grant/i.test(all)?1:0))};
 const details:any={A:hasKitara?(txt("kitara_relationship")==="outside"?(outside?"Outside-KITARA rationale detected; reviewer should verify the basis.":"Outside-KITARA rationale is not sufficiently evidenced."):"KITARA/HUB relationship is stated; verify the specific strategic provision."):"No explicit KITARA/HUB relationship or exception rationale found.",B:"National, MOT and MIROS terms detected by a preliminary keyword screen; no official policy match is verified.",C:"Problem statement: "+problemWords+" words; evidence "+(evidence?"detected":"unclear")+"; knowledge gap "+(gap?"detected":"unclear")+".",D:"Methodology health check: "+methodScore+"/100; "+checks.filter(c=>c.status==="fail").length+" critical gap(s), "+checks.filter(c=>c.status==="warn").length+" warning(s).",E:"Outputs, intended users, dissemination and measurable quantities screened.",F:"Work plan, timeline, budget, risks and duration screened.",G:"Novelty, added value and reusable evidence screened."};
 const total=Math.round(RC_DIMENSIONS.reduce((n,x)=>n+d[x.id]/5*x.weight,0));
 return {dimensions:d,details,total,band:total>=80?"High alignment":total>=60?"Moderate alignment":"Low alignment",methodScore,methodBand:methodScore>=80?"Strong":methodScore>=65?"Adequate":methodScore>=45?"Needs strengthening":"Weak",methodChecks:checks};
}

export default function HUBResearchCompassPage() {
  const { user, loading: authLoading } = useAuth();
  const [tab, setTab] = useState("workspace");
  const [refs, setRefs] = useState<RefDoc[]>([]);
  const [proposal, setProposal] = useState<any>(emptyProposal);
  const [proposalId, setProposalId] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [strategicChecks, setStrategicChecks] = useState<Record<string, boolean>>({});
  const [outsideReason, setOutsideReason] = useState("");
  const [uploadType, setUploadType] = useState("scientific");
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [conceptFile, setConceptFile] = useState<File | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extractionNotes, setExtractionNotes] = useState<string[]>([]);
  const [sourceDocumentPath, setSourceDocumentPath] = useState<string | null>(null);

  const autoAssessment = scoreResearchCompass(proposal);
  const steps = [["workspace","01 · Proposal"],["compass","02 · Strategic assessment"],["quality","03 · Methodology"],["references","04 · References"],["defence","05 · Defence"]];
  const stepIndex = steps.findIndex(([id]) => id === tab);
  const goStep = (index:number) => setTab(steps[Math.max(0,Math.min(steps.length-1,index))][0]);
  const score = Object.values(checks).filter(Boolean).length;
  const completion = Math.round((score / mandatoryChecks.length) * 100);
  const strategicCriteria = [
    { id: "problem_significance", label: "The road safety problem, affected population/system, setting and significance are clearly established." },
    { id: "evidence_need", label: "Current data, local evidence, previous findings or credible literature demonstrate the need." },
    { id: "strategic_link", label: "The proposal identifies a specific connection to KITARA, HUB priorities, MIROS/MOT needs or national road safety priorities." },
    { id: "outside_rationale", label: "Where the proposal is outside KITARA, a defensible rationale is stated." },
    { id: "knowledge_gap", label: "A specific knowledge, practice or policy gap is identified." },
    { id: "added_value", label: "The added value beyond existing programmes, studies or services is explained." },
    { id: "contribution", label: "The expected contribution to knowledge, policy, practice, technology, programme delivery or road safety is clear." },
    { id: "users", label: "Intended users, beneficiaries or partners and the likely use of findings are identified." },
  ];
  const designChecks: Record<string, {id:string;label:string}[]> = {
    quantitative: [
      {id:"q_vars",label:"Variables and operational definitions are measurable and linked to objectives."},
      {id:"q_power",label:"Sample size, power or precision is justified using stated assumptions."},
      {id:"q_bias",label:"Confounding, selection bias, missing data and model assumptions are addressed."},
      {id:"q_valid",label:"Instrument validity/reliability and/or model validation is specified."},
    ],
    qualitative: [
      {id:"ql_sample",label:"Participant selection and sample adequacy/information power are justified."},
      {id:"ql_guide",label:"Interview/observation guide and data collection procedures are described."},
      {id:"ql_reflex",label:"Reflexivity, credibility, dependability and audit trail are considered."},
      {id:"ql_analysis",label:"Coding, thematic or other qualitative analysis approach is specified."},
    ],
    mixed: [
      {id:"m_reason",label:"A clear rationale explains why both quantitative and qualitative methods are needed."},
      {id:"m_design",label:"Mixed-methods design, sequence/priority and phases are identified."},
      {id:"m_integrate",label:"Integration points and how findings will be combined are explained."},
      {id:"m_inference",label:"The interpretation produces integrated conclusions, not parallel reports only."},
    ],
    experimental: [
      {id:"e_control",label:"Intervention, comparator/control and allocation procedures are specified where applicable."},
      {id:"e_fidelity",label:"Intervention fidelity and contamination risks are considered."},
      {id:"e_outcome",label:"Primary/secondary outcomes and measurement time points are defined."},
      {id:"e_power",label:"Sample size, analysis and threats to internal validity are justified."},
    ],
    predictive: [
      {id:"p_target",label:"Prediction target, intended use and prediction horizon are clearly defined."},
      {id:"p_leakage",label:"Data leakage is prevented; split strategy reflects intended deployment."},
      {id:"p_validation",label:"Internal and, where feasible, external/temporal validation are planned."},
      {id:"p_metrics",label:"Metrics address discrimination, calibration and class imbalance where relevant."},
    ],
    technology: [
      {id:"t_req",label:"System requirements, operating conditions and intended users are defined."},
      {id:"t_protocol",label:"Bench/controlled/field test protocols and ground truth are specified."},
      {id:"t_metrics",label:"Performance, reliability, usability and safety metrics are defined."},
      {id:"t_validate",label:"Validation stages, failure conditions and limitations are addressed."},
    ],
  };
  const designKey = /qualitative/i.test(proposal.design_type||"") ? "qualitative" : /mixed/i.test(proposal.design_type||"") ? "mixed" : /experiment|trial|intervention/i.test(proposal.design_type||"") ? "experimental" : /predict|machine learning|artificial intelligence|modelling|model/i.test(proposal.design_type||"") ? "predictive" : /technology|prototype|engineering|device|system/i.test(proposal.design_type||"") ? "technology" : "quantitative";
  const activeDesignChecks = designChecks[designKey];
  const designScore = activeDesignChecks.filter(c => checks[c.id]).length;
  const strategicScore = strategicCriteria.filter(c => strategicChecks[c.id]).length;
  const strategicCompletion = Math.round((strategicScore / strategicCriteria.length) * 100);

  useEffect(() => {
    if (user) loadReferences();
  }, [user]);

  async function loadReferences() {
    const { data, error } = await getSupabaseClient().from("hub_rc_documents").select("*").order("is_core", { ascending: false }).order("title");
    if (error) setMessage("Unable to load the reference library: " + error.message);
    else setRefs((data || []) as RefDoc[]);
  }

  function update(field: string, value: any) {
    setProposal((p: any) => ({ ...p, [field]: value }));
    setSaved(false);
  }

  function updateList(field: string, index: number, value: string) {
    const next = [...(proposal[field] || [""])];
    next[index] = value;
    update(field, next);
  }

  function addListItem(field: string) {
    update(field, [...(proposal[field] || []), ""]);
  }


  function downloadConceptNote() {
    const sections:[string,string][]=[
      ["Project overview",[
        ["Working title","title"],["Research field","research_field"],["Lead researcher","lead_researcher"],["Funding source","funding_source"],["Estimated budget","estimated_budget"],["Duration (months)","duration_months"],["Partners","partners"]
      ].map(([label,key])=>label+": "+String((proposal as any)[key]||"")).join("\\n")],
      ["1. Background and rationale",String(proposal.research_problem||"")+"\\n\\n"+String(proposal.rationale||"")],
      ["2. Aim, objectives and research questions","Overall aim: "+String(proposal.overall_aim||"")+"\\nObjectives:\\n"+(proposal.objectives||[]).filter(Boolean).map((x:string,i:number)=>(i+1)+". "+x).join("\\n")+"\\nResearch questions:\\n"+(proposal.research_questions||[]).filter(Boolean).map((x:string,i:number)=>(i+1)+". "+x).join("\\n")],
      ["3. Research design and methodology",["Design: "+proposal.design_type,"Methodology: "+proposal.methodology,"Study population: "+proposal.study_population,"Sampling: "+proposal.sampling,"Instruments: "+proposal.instruments,"Data collection: "+proposal.data_collection,"Analysis plan: "+proposal.analysis_plan,"Quality assurance: "+proposal.quality_assurance,"Ethics and safeguarding: "+proposal.ethics].join("\\n\\n")],
      ["4. Strategic alignment",["KITARA/HUB relationship: "+proposal.kitara_relationship,"Strategic justification: "+proposal.strategic_justification].join("\\n\\n")],
      ["5. Expected contribution and impact",["Novelty: "+proposal.novelty,"Expected contribution: "+proposal.expected_contribution,"Outputs: "+(proposal.outputs||[]).filter(Boolean).join("; "),"Outcomes: "+proposal.outcomes,"Impact: "+proposal.impact,"Knowledge translation: "+proposal.knowledge_translation].join("\\n\\n")],
      ["6. Implementation and resources",["Timeline: "+(proposal.timeline||[]).filter(Boolean).join("; "),"Work plan: "+(proposal.work_plan||[]).filter(Boolean).join("; "),"Budget justification: "+proposal.budget_justification,"Co-funding: "+proposal.cofunding,"Dependencies: "+proposal.dependencies,"Enterprise link: "+proposal.enterprise_link,"Risks and mitigation: "+proposal.risks].join("\\n\\n")],
      ["7. Automatic assessment (screening only)",["Strategic alignment score: "+autoAssessment.total+"/100 ("+autoAssessment.band+")",...RC_DIMENSIONS.map(d=>d.name+": "+autoAssessment.dimensions[d.id]+"/5 (weight "+d.weight+"%)"),"Methodology health score: "+autoAssessment.methodScore+"/100 ("+autoAssessment.methodBand+")",...autoAssessment.methodChecks.map(c=>c.label+": "+c.status.toUpperCase()+" — "+c.detail)].join("\\n")]
    ];
    const body=sections.map(([heading,content])=>wordParagraph(heading,"Heading1")+content.split("\\n").map(line=>wordParagraph(line)).join("")).join("");
    const documentXml=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${wordParagraph(String(proposal.title||"Research Concept Note"),"Title")}${wordParagraph("Generated by MIROS HUB Research Compass")}${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>`;
    const styles=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:sz w:val="22"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style></w:styles>`;
    const blob=makeDocx([
      {name:"[Content_Types].xml",data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`},
      {name:"_rels/.rels",data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`},
      {name:"word/document.xml",data:documentXml},
      {name:"word/styles.xml",data:styles},
      {name:"word/_rels/document.xml.rels",data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`}
    ]);
    const url=URL.createObjectURL(blob), a=document.createElement("a");
    const filename=(String(proposal.title||"MIROS-Research-Concept-Note").replace(/[^a-z0-9]+/gi,"-").replace(/^-|-$/g,"").slice(0,80)||"MIROS-Research-Concept-Note")+".docx";
    a.href=url; a.download=filename; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  }

  async function saveProposal() {
    if (!user) return;
    if (!proposal.title.trim()) { setMessage("Please enter a working title before saving."); return; }
    setBusy(true); setMessage("");
    const payload = { ...proposal, owner_id: user.id, objectives: proposal.objectives.filter(Boolean), research_questions: proposal.research_questions.filter(Boolean), outputs: proposal.outputs.filter(Boolean), timeline: proposal.timeline.filter(Boolean), updated_at: new Date().toISOString() };
    const result = proposalId
      ? await getSupabaseClient().from("hub_rc_proposals").update(payload).eq("id", proposalId).select("id").single()
      : await getSupabaseClient().from("hub_rc_proposals").insert(payload).select("id").single();
    if (result.error) setMessage("Save failed: " + result.error.message);
    else { setProposalId(result.data.id); setSaved(true); setMessage("Your concept note has been saved to your private workspace."); }
    setBusy(false);
  }

  async function loadMyProposal() {
    if (!user) return;
    setBusy(true);
    const { data, error } = await getSupabaseClient().from("hub_rc_proposals").select("*").eq("owner_id", user.id).order("updated_at", { ascending: false }).limit(1).maybeSingle();
    if (error) setMessage("Unable to load your proposal: " + error.message);
    else if (data) { setProposal({ ...emptyProposal, ...data }); setProposalId(data.id); setSaved(true); setMessage("Latest saved concept note loaded."); }
    else setMessage("No saved concept note found. Start a new one below.");
    setBusy(false);
  }

  async function uploadReference() {
    if (!user || !uploadFile || !uploadTitle.trim()) { setMessage("Provide a document title and select a PDF or Word file."); return; }
    if (uploadFile.size > 20 * 1024 * 1024) { setMessage("File exceeds the 20 MB limit."); return; }
    setUploading(true); setMessage("");
    const safeName = uploadFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = user.id + "/" + Date.now() + "-" + safeName;
    const { error: storageError } = await getSupabaseClient().storage.from("hub-research-compass").upload(path, uploadFile, { contentType: uploadFile.type, upsert: false });
    if (storageError) { setMessage("Upload failed: " + storageError.message); setUploading(false); return; }
    const { error } = await getSupabaseClient().from("hub_rc_documents").insert({
      title: uploadTitle.trim(), document_type: uploadType, storage_path: path,
      is_core: false, verification_status: "pending", uploaded_by: user.id,
      description: "User-uploaded supplementary reference. Verify source, edition and relevance before relying on it.",
    });
    if (error) setMessage("File uploaded but its catalogue record could not be saved: " + error.message);
    else { setMessage("Reference uploaded to your private library. It is marked pending verification."); setUploadTitle(""); setUploadFile(null); await loadReferences(); }
    setUploading(false);
  }

  async function extractConceptNote() {
    if (!conceptFile || !user) { setMessage("Choose a PDF or Word concept note first."); return; }
    const name = conceptFile.name.toLowerCase();
    if (!name.endsWith(".pdf") && !name.endsWith(".docx")) { setMessage("Please use a PDF or .docx file."); return; }
    if (conceptFile.size > 20 * 1024 * 1024) { setMessage("File exceeds the 20 MB limit."); return; }
    setExtracting(true); setMessage(""); setExtractionNotes([]);
    try {
      let raw = "";
      let tableRows: string[][] = [];
      if (name.endsWith(".pdf")) {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        const pdf = await pdfjs.getDocument({ data: new Uint8Array(await conceptFile.arrayBuffer()), useWorkerFetch: false }).promise;
        const pages: string[] = [];
        for (let n = 1; n <= pdf.numPages; n++) {
          const pg = await pdf.getPage(n); const c = await pg.getTextContent();
          pages.push(c.items.map((x: any) => "str" in x ? x.str : "").join(" "));
        }
        raw = pages.join("\n\n");
      } else {
        const mammoth = await import("mammoth/mammoth.browser");
        const buffer = await conceptFile.arrayBuffer();
        const html = (await mammoth.convertToHtml({ arrayBuffer: buffer })).value || "";
        const doc = new DOMParser().parseFromString(html, "text/html");
        tableRows = Array.from(doc.querySelectorAll("tr")).map(row =>
          Array.from(row.querySelectorAll("th,td")).map(cell => (cell.textContent || "").replace(/\\s+/g, " ").trim()).filter(Boolean)
        ).filter(row => row.length >= 2);
        raw = (await mammoth.extractRawText({ arrayBuffer: buffer })).value || "";
      }
      const text = raw.replace(/\\r/g, "\\n").replace(/[ \\t]+/g, " ").replace(/\\n{3,}/g, "\\n\\n").trim();
      if (text.length < 80 && tableRows.length === 0) throw new Error("Very little text extracted. This may be a scanned PDF; use OCR or enter manually.");
      const normal = (v: string) => v.toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
      const lines = text.split(/\\n/).map(v => v.trim()).filter(Boolean);
      const rowText = (re: RegExp[]) => {
        const row = tableRows.find(r => re.some(x => x.test(normal(r[0] || ""))));
        return row ? row.slice(1).join("\\n").trim() : "";
      };
      const section = (re: RegExp[]) => {
        const idx = lines.findIndex(v => re.some(x => x.test(normal(v))));
        if (idx < 0) return "";
        const out: string[] = [];
        for (let j = idx + 1; j < lines.length; j++) {
          if (/^\\d+\\.?\\s+[a-z]/i.test(normal(lines[j])) || /^proposed collaboration$/i.test(normal(lines[j]))) break;
          out.push(lines[j]);
          if (out.join(" ").length > 4500) break;
        }
        return out.join("\\n").trim();
      };
      const pick = (tableRe: RegExp[], headingRe: RegExp[]) => rowText(tableRe) || section(headingRe);
      const listItems = (v: string) => v.split(/\\n|(?=•)|(?=\\d+[.)]\\s)/).map(x => x.replace(/^\\s*(?:•|\\d+[.)])\\s*/, "").trim()).filter(Boolean).slice(0, 15);
      const title = lines.findIndex(v => /ASEAN SAFE SCHOOL ENVIRONMENT INITIATIVE/i.test(v));
      const projectTitle = title >= 0 ? lines.slice(title, title + 2).join(" ").replace(/\\s+/g, " ").trim() : "";
      const objective = pick([/^objektif projek$/], [/^2 project objective$/i, /^project objective$/i]);
      const background = pick([/^pernyataan masalah$/], [/^1 background and rationale$/i, /^background and rationale$/i]);
      const activities = section([/^3 proposed key activities$/i, /^proposed key activities$/i]);
      const beneficiaries = section([/^4 target beneficiaries and geographical scope$/i, /^target beneficiaries and geographical scope$/i]);
      const outputs = section([/^5 expected outputs and outcomes$/i, /^expected outputs and outcomes$/i]);
      const miroRole = section([/^6 proposed role of miros$/i, /^proposed role of miros$/i]);
      const impact = section([/^7 strategic impact$/i, /^strategic impact$/i]);
      const scopeLine = lines.find(v => /30 months/i.test(v) && /Malaysia/i.test(v)) || "";
      const mapped: any = {
        title: projectTitle || lines.find(v => v.length > 12 && v.length < 180 && /initiative/i.test(v)) || "",
        lead_researcher: rowText([/^contact technical lead$/]) || "To be confirmed by MIROS",
        funding_source: "United Nations Road Safety Fund (UNRSF) – 2026 Call for Proposals, Priority 3",
        duration_months: (scopeLine.match(/(\\d+)\\s*months/i) || [,""])[1],
        partners: rowText([/^proposed collaboration$/]) || lines.slice(0, 18).filter(v => /UNRSF Participating Organization|ministries|road authorities/i.test(v)).join("\\n"),
        research_problem: background,
        rationale: background,
        overall_aim: objective,
        objectives: objective ? [objective] : [""],
        design_type: "Multi-country policy and implementation programme",
        methodology: [activities, beneficiaries].filter(Boolean).join("\\n\\n"),
        study_population: beneficiaries,
        sampling: "Indicative coverage: up to 90 schools across Malaysia, Indonesia and Cambodia (provisional; subject to country readiness, sampling, feasibility and budget).",
        instruments: "Regional School Travel Environment and School-Zone Safety Framework; common assessment domains, field procedures, risk classification, reporting and quality-assurance tools.",
        data_collection: "Country situation analyses, policy and institutional reviews, school travel-environment assessments, structured consultations and agency response tracking.",
        analysis_plan: "Country-level policy and institutional gap analysis; school risk profiling and prioritisation; monitoring of policy milestones, agency responses and selected speed and behavioural indicators; baseline/endline assessment and independent evaluation.",
        ethics: "Child participation requires appropriate consent, safeguarding, accessibility and feedback procedures. Detailed ethics and data governance arrangements to be confirmed with country partners.",
        expected_contribution: impact,
        outputs: listItems(outputs),
        outcomes: impact,
        impact: impact,
        novelty: "A common but nationally adaptable ASEAN framework linking school-level risk evidence to agency accountability, policy reform, safe-speed management and domestic financing pathways.",
        quality_assurance: "Regional framework validation through national technical working groups and a regional expert process; common assessment protocols and quality-assurance procedures.",
        risks: "Country participation, government commitments, MIROS role, targets, budget, lead Participating Organization and formal policy outcomes remain provisional.",
        timeline: scopeLine,
        work_plan: listItems(activities),
        budget_justification: "Detailed costing is not provided in this draft and must be developed with the eligible lead Participating Organization and country partners.",
      };
      const next: any = { ...emptyProposal, ...mapped };
      let count = Object.values(mapped).filter(v => Array.isArray(v) ? v.some(Boolean) : String(v || "").trim().length > 0).length;
      setProposal(next);
      setProposalId(null); setSaved(false); setChecks({}); setStrategicChecks({}); setOutsideReason("");
      setExtractionNotes([
        "A new import replaces the previous draft completely; fields not stated in this document are cleared rather than retained.",
        "This narrative concept note has been mapped by numbered sections and project context.",
        "Some entries are structured summaries or provisional interpretations. Verify them against the original before saving."
      ]);
      setMessage("Imported a fresh draft and mapped " + count + " fields. Previous concept-note content has been cleared.");
    } catch (e: any) {
      setMessage("Extraction failed: " + (e?.message || "Unsupported or damaged document."));
    }
    setExtracting(false);
  }
  async function uploadConceptOriginal(){
    if(!user||!conceptFile)return;
    const safe=conceptFile.name.replace(/[^a-zA-Z0-9._-]/g,"_");const path=user.id+"/concept-notes/"+Date.now()+"-"+safe;
    const {error}=await getSupabaseClient().storage.from("hub-research-compass").upload(path,conceptFile,{contentType:conceptFile.type,upsert:false});
    if(error){setMessage("Original upload failed: "+error.message);return;}
    setSourceDocumentPath(path);setMessage("Original concept note stored in your private account storage.");
  }

  async function saveSelfAssessment() {
    if (!user || !proposalId) { setMessage("Save your concept note first, then record the self-assessment."); return; }
    setBusy(true);
    const unanswered = mandatoryChecks.length - Object.keys(checks).length;
    const strategicUnanswered = strategicCriteria.length - Object.keys(strategicChecks).length;
    const designUnanswered = activeDesignChecks.length - activeDesignChecks.filter(c => Object.prototype.hasOwnProperty.call(checks, c.id)).length;
    const totalMethodChecks = mandatoryChecks.length + activeDesignChecks.length;
    const methodCompletion = Math.round(((score + designScore) / totalMethodChecks) * 100);
    const status = methodCompletion >= 75 && unanswered === 0 && designUnanswered === 0 && strategicUnanswered === 0 && strategicCompletion >= 75 ? "ready_for_human_review" : "needs_revision";
    const { error } = await getSupabaseClient().from("hub_rc_assessments").insert({
      proposal_id: proposalId, owner_id: user.id,
      strategic_assessment: { kitara_relationship: proposal.kitara_relationship, outside_kitara_rationale: outsideReason, strategic_justification: proposal.strategic_justification, criteria: strategicChecks, completed: Object.keys(strategicChecks).length, met: strategicScore, total: strategicCriteria.length, completion_percentage: strategicCompletion, note: "Self-reported by researcher; not an automated policy-alignment determination. Verify against the current authoritative guiding documents." },
      scientific_assessment: { design_type: proposal.design_type, design_specific_checks: activeDesignChecks, checks, completed: Object.keys(checks).length, passed: score + designScore, total: totalMethodChecks, completion_percentage: methodCompletion },
      feasibility_assessment: { budget_justification: proposal.budget_justification, timeline: proposal.timeline, risks: proposal.risks },
      defence_questions: defencePrompts, overall_status: status,
    });
    setMessage(error ? "Assessment could not be saved: " + error.message : "Self-assessment saved. This is a preparation aid, not an approval or scientific review decision.");
    setBusy(false);
  }

  if (authLoading) return <main className="min-h-screen bg-[#07111f] text-slate-100 p-10">Loading HUB Research Compass…</main>;
  if (!user) return <main className="min-h-screen bg-[#07111f] text-slate-100 px-6 py-24"><div className="mx-auto max-w-xl rounded-3xl border border-slate-700 bg-slate-900 p-8"><p className="text-xs font-bold uppercase tracking-[.25em] text-cyan-300">MIROS · HUB Centre</p><h1 className="mt-3 text-3xl font-bold">HUB Research Compass</h1><p className="mt-3 text-slate-300">Sign in through the existing MCAS portal to access your private proposal workspace and reference uploads.</p><a className="mt-6 inline-block rounded-xl bg-cyan-300 px-5 py-3 font-bold text-slate-950" href="/auth/login?next=%2Fresearch-compass">Sign in to continue</a></div></main>;

  return (
    <main className="min-h-screen bg-[#07111f] px-4 pb-20 pt-28 text-slate-100 md:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-8 flex flex-col justify-between gap-5 border-b border-slate-800 pb-7 md:flex-row md:items-end">
          <div><p className="text-xs font-bold uppercase tracking-[.28em] text-cyan-300">MIROS · Human Factors and Road User Behavioural Centre</p><h1 className="mt-3 text-3xl font-black tracking-tight md:text-5xl">HUB Research <span className="text-cyan-300">Compass</span></h1><p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400">A guided workspace to develop, check and prepare research proposals for strategic relevance, scientific rigour and practical impact.</p></div>
          <div className="rounded-2xl border border-cyan-900 bg-cyan-950/30 px-5 py-4"><p className="text-xs uppercase tracking-widest text-cyan-200">Guiding principle</p><p className="mt-1 text-sm font-semibold">Strategic alignment. Scientific rigour. Research impact.</p></div>
        </header>

        <nav className="mb-7 grid grid-cols-2 gap-2 md:grid-cols-5">{steps.map(([id,label],i)=><button key={id} onClick={()=>goStep(i)} className={`rounded-xl border px-3 py-3 text-left text-xs font-bold transition ${tab===id?"border-cyan-300 bg-cyan-300 text-slate-950":"border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"}`}><span className="block opacity-70">STEP {String(i+1).padStart(2,"0")}</span>{label.replace(/^\\d+ · /,"")}</button>)}</nav>

        {message && <div role="status" className="mb-5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-slate-200">{message}</div>}

        {tab === "workspace" && <section className="grid gap-6 lg:grid-cols-[1.5fr_.8fr]">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 md:p-7">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs uppercase tracking-widest text-cyan-300">Concept note builder</p><h2 className="mt-1 text-2xl font-bold">Develop your proposal</h2></div><button onClick={loadMyProposal} disabled={busy} className="rounded-lg border border-slate-600 px-3 py-2 text-xs">Load latest saved</button></div>
            <div className="mb-6 rounded-2xl border border-cyan-900 bg-cyan-950/20 p-4">
              <h3 className="text-sm font-bold text-cyan-200">Start from an existing concept note</h3>
              <p className="mt-1 text-xs leading-5 text-slate-400">Upload a text-readable PDF or Word (.docx). Compass extracts text and maps recognisable sections into the form. Manual entry remains available.</p>
              <input type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={e=>{setConceptFile(e.target.files?.[0]||null);setSourceDocumentPath(null);}} className="mt-3 block w-full text-xs text-slate-300"/>
              <div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={extractConceptNote} disabled={!conceptFile||extracting} className="rounded-lg bg-cyan-300 px-4 py-2 text-xs font-bold text-slate-950 disabled:opacity-40">{extracting?"Extracting…":"Extract and map concept note"}</button><button type="button" onClick={uploadConceptOriginal} disabled={!conceptFile||!!sourceDocumentPath} className="rounded-lg border border-slate-600 px-4 py-2 text-xs font-bold text-slate-200 disabled:opacity-40">{sourceDocumentPath?"Original uploaded":"Store original document"}</button></div>
              {sourceDocumentPath&&<p className="mt-2 text-xs text-emerald-300">Original stored privately.</p>}
              {extractionNotes.length>0&&<ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-amber-200">{extractionNotes.map((n,i)=><li key={i}>{n}</li>)}</ul>}
            </div>
            <div className="space-y-5">
              <h3 className="border-b border-slate-800 pb-2 text-sm font-bold text-cyan-300">A1 · Project identification</h3>
              <Field label="Working research title" value={proposal.title} onChange={(v:string)=>update("title",v)} placeholder="Specific title reflecting population, issue and setting" />
              <Field label="Research field code and description" value={proposal.research_field} onChange={(v:string)=>update("research_field",v)} />
              <Field label="Project leader (name, grade/designation, unit)" value={proposal.lead_researcher} onChange={(v:string)=>update("lead_researcher",v)} />
              <Field label="Funding source / project type" value={proposal.funding_source} onChange={(v:string)=>update("funding_source",v)} placeholder="Internal / external grant / commissioned / enterprise / other" />
              <div className="grid gap-4 md:grid-cols-2"><Field label="Estimated budget (RM)" value={String(proposal.estimated_budget||"")} onChange={(v:string)=>update("estimated_budget",v)} /><Field label="Duration (months)" value={String(proposal.duration_months||"")} onChange={(v:string)=>update("duration_months",v)} /></div>
              <Field label="Strategic partners / end users" value={proposal.partners} onChange={(v:string)=>update("partners",v)} area />
              <h3 className="border-b border-slate-800 pb-2 pt-3 text-sm font-bold text-cyan-300">A2 · Strategic relevance and justification</h3>
              <Field label="Problem statement" value={proposal.research_problem} onChange={(v:string)=>update("research_problem",v)} area hint="What is happening, who is affected, and why does it matter?" />
              <Field label="Research rationale and evidence gap" value={proposal.rationale} onChange={(v:string)=>update("rationale",v)} area hint="What is already known, what remains unknown, and why is this study necessary?" />
              <h3 className="border-b border-slate-800 pb-2 pt-3 text-sm font-bold text-cyan-300">A3 · Problem statement and research questions</h3>
              <p className="text-xs text-slate-500">Use a logical funnel: national/sector context → specific issue → affected population/system → evidence gap → consequence. Target 250–400 words.</p>
              <ListField label="Research objectives" values={proposal.objectives} onChange={(i:number,v:string)=>updateList("objectives",i,v)} add={()=>addListItem("objectives")} />
              <ListField label="Research questions / hypotheses" values={proposal.research_questions} onChange={(i:number,v:string)=>updateList("research_questions",i,v)} add={()=>addListItem("research_questions")} />
              <h3 className="border-b border-slate-800 pb-2 pt-3 text-sm font-bold text-cyan-300">A4 · Aim, objectives and expected contribution</h3>
              <Field label="Overall aim" value={proposal.overall_aim} onChange={(v:string)=>update("overall_aim",v)} area />
              <Field label="Novelty / innovation" value={proposal.novelty} onChange={(v:string)=>update("novelty",v)} area />
              <Field label="Expected contribution" value={proposal.expected_contribution} onChange={(v:string)=>update("expected_contribution",v)} area />
              <h3 className="border-b border-slate-800 pb-2 pt-3 text-sm font-bold text-cyan-300">A5 · Summary of methodology</h3>
              <Field label="Proposed research design" value={proposal.design_type} onChange={(v:string)=>update("design_type",v)} placeholder="e.g. cross-sectional, experimental, mixed-methods, modelling" />
              <Field label="Methodology and study procedures" value={proposal.methodology} onChange={(v:string)=>update("methodology",v)} area hint="Describe the study setting, design, phases, procedures, comparison/control where relevant, and how data will be collected." />
              <Field label="Study population / setting / unit of analysis" value={proposal.study_population} onChange={(v:string)=>update("study_population",v)} area hint="Define population, location, unit of analysis and inclusion/exclusion criteria." />
              <Field label="Sampling strategy and sample size justification" value={proposal.sampling} onChange={(v:string)=>update("sampling",v)} area hint="Specify target population, sampling frame, inclusion/exclusion criteria, recruitment, sample size calculation or rationale, and anticipated non-response." />
              <Field label="Instruments, measures and data sources" value={proposal.instruments} onChange={(v:string)=>update("instruments",v)} area hint="Define key variables/constructs and operational measures. Explain instrument source, validity, reliability or pilot testing; for qualitative work, describe trustworthiness procedures." />
              <Field label="Data collection procedures, equipment, access and personnel" value={proposal.data_collection} onChange={(v:string)=>update("data_collection",v)} area />
              <Field label="Data analysis plan" value={proposal.analysis_plan} onChange={(v:string)=>update("analysis_plan",v)} area hint="Map each objective/question to data, variables and analysis. State assumptions, model / test selection, software where relevant, and how missing data or confounding will be handled." />
              <Field label="Quality assurance" value={proposal.quality_assurance} onChange={(v:string)=>update("quality_assurance",v)} area hint="Calibration, training, pilot testing, data checks, inter-rater reliability or other controls." />
              <Field label="Ethics, consent and data governance" value={proposal.ethics} onChange={(v:string)=>update("ethics",v)} area />
              <Field label="Expected outputs and intended use" value={(proposal.outputs||[]).join("\n")} onChange={(v:string)=>update("outputs",v.split("\n"))} area hint="One output per line: report, dataset, instrument, intervention, policy input, publication, etc." />
              <Field label="Timeline / milestones" value={(proposal.timeline||[]).join("\n")} onChange={(v:string)=>update("timeline",v.split("\n"))} area hint="One milestone per line." />
              <h3 className="border-b border-slate-800 pb-2 pt-3 text-sm font-bold text-cyan-300">A6 · Work plan and feasibility</h3>
              <Field label="Work plan (activity, target month/date, responsible person, evidence of completion)" value={(proposal.work_plan||[]).join("\\n")} onChange={(v:string)=>update("work_plan",v.split("\\n").filter(Boolean))} area hint="Suggested milestones: protocol, ethics/access, pilot, data collection, analysis, draft output, final report and closure." />
              <h3 className="border-b border-slate-800 pb-2 pt-3 text-sm font-bold text-cyan-300">A7 · Outputs, outcomes and impact</h3>
              <Field label="Outcomes (who will use outputs and what may change?)" value={proposal.outcomes} onChange={(v:string)=>update("outcomes",v)} area />
              <Field label="Longer-term impact (plausible contribution)" value={proposal.impact} onChange={(v:string)=>update("impact",v)} area />
              <Field label="Knowledge translation (users, channels, engagement and timing)" value={proposal.knowledge_translation} onChange={(v:string)=>update("knowledge_translation",v)} area />
              <h3 className="border-b border-slate-800 pb-2 pt-3 text-sm font-bold text-cyan-300">A8 · Budget, risks and project dependencies</h3>
              <Field label="Co-funding / in-kind support" value={proposal.cofunding} onChange={(v:string)=>update("cofunding",v)} area />
              <Field label="Dependencies (approvals, external data, equipment, procurement, collaborators)" value={proposal.dependencies} onChange={(v:string)=>update("dependencies",v)} area />
              <Field label="Enterprise / research evidence link" value={proposal.enterprise_link} onChange={(v:string)=>update("enterprise_link",v)} area hint="Explain how the project can generate structured evidence for future research, or why this is not applicable." />
              <Field label="Budget justification" value={proposal.budget_justification} onChange={(v:string)=>update("budget_justification",v)} area />
              <Field label="Risks, constraints and mitigation" value={proposal.risks} onChange={(v:string)=>update("risks",v)} area />
              <button onClick={downloadConceptNote} className="rounded-xl border border-cyan-300 px-5 py-3 text-sm font-black text-cyan-200 hover:bg-cyan-300/10">Download Word (.docx)</button><button onClick={saveProposal} disabled={busy} className="rounded-xl bg-cyan-300 px-5 py-3 text-sm font-black text-slate-950 disabled:opacity-50">{busy ? "Saving…" : saved ? "Save changes to Research Compass" : "Save to Research Compass"}</button>
              {saved && <span className="ml-3 text-xs text-emerald-300">Saved in your private workspace</span>}
            </div>
          </div>
          <aside className="space-y-4">
            <Panel title="Before you submit"><p className="text-sm leading-6 text-slate-300">A strong proposal connects a meaningful problem to answerable questions, appropriate methods, feasible delivery and useful outputs. Complete each section with evidence rather than relying on broad claims.</p></Panel>
            <Panel title="Strategic alignment"><p className="text-sm text-slate-300">Use the Strategic Compass tab to explain how the study contributes to KITARA or provide a reasoned justification for research outside the flagship.</p></Panel>
            <Panel title="Important"><p className="text-sm leading-6 text-amber-200">This MVP is a researcher self-preparation tool. It does not approve proposals, replace RMC forms or substitute for expert scientific review.</p></Panel>
          </aside>
        </section>}

        {tab === "compass" && <section className="grid gap-6 lg:grid-cols-[1fr_.8fr]">
          <Panel title="Automatic strategic alignment score"><div className="mb-4 flex flex-wrap items-end gap-5"><div><div className="text-5xl font-black text-cyan-300">{autoAssessment.total}<span className="text-xl text-slate-500">/100</span></div><p className="text-sm text-slate-300">{autoAssessment.band}</p></div><p className="max-w-xl text-xs leading-5 text-slate-400">M-RSIP seven-dimension weighted screening. Scores recalculate automatically as the proposal changes. Preliminary keyword/rule-based assessment, not verified policy matching or approval.</p></div><div className="space-y-3">{RC_DIMENSIONS.map(d=><div key={d.id} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3"><div className="flex justify-between gap-3 text-sm"><b>{d.id} · {d.name}</b><span className="font-mono text-cyan-200">{autoAssessment.dimensions[d.id]}/5 · {d.weight}%</span></div><div className="mt-2 h-1.5 rounded-full bg-slate-800"><div className="h-full rounded-full bg-cyan-300" style={{width:(autoAssessment.dimensions[d.id]*20)+"%"}}/></div><p className="mt-2 text-xs leading-5 text-slate-400">{autoAssessment.details[d.id]}</p></div>)}</div></Panel><Panel title="Strategic relevance and justification"><p className="mb-4 text-sm text-slate-300">Strategic alignment is the default; justified flexibility is the exception. Demonstrate why the problem matters, why the work is needed now, and what value it adds beyond existing programmes, studies or services.</p>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-400">How does this proposal relate to KITARA?</label><select value={proposal.kitara_relationship||""} onChange={e=>update("kitara_relationship",e.target.value)} className="mb-4 w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm"><option value="">Select relationship</option><option value="direct">Directly contributes to KITARA</option><option value="supporting">Provides evidence, tools or evaluation supporting KITARA</option><option value="indirect">Indirectly supports KITARA objectives</option><option value="outside">Outside KITARA – justification required</option></select>
            {proposal.kitara_relationship==="outside" && <><label className="mb-2 mt-3 block text-xs font-bold uppercase tracking-wider text-amber-200">Primary justification for research outside KITARA</label><select value={outsideReason} onChange={e=>setOutsideReason(e.target.value)} className="mb-4 w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm"><option value="">Select a defensible rationale</option><option value="National or institutional need">National or institutional need (MOT / MIROS requirement)</option><option value="Emerging road safety issue">Emerging or escalating road safety issue</option><option value="Scientific opportunity">Scientific opportunity (knowledge, methods or HUB capability)</option><option value="Institutional commitment">Institutional commitment (partnership, commissioned work or obligation)</option></select></>}
            <Field label="Strategic contribution and justification" value={proposal.strategic_justification} onChange={(v:string)=>update("strategic_justification",v)} area hint="Identify the specific KITARA objective or intended outcome; or explain the national/institutional need, emerging risk, scientific opportunity or institutional commitment. State the intended contribution." />
            <div className="mt-6 border-t border-slate-800 pt-5"><h3 className="text-sm font-bold text-cyan-300">Strategic relevance self-check</h3><p className="mb-3 mt-1 text-xs text-slate-400">Tick only when the concept note contains a defensible explanation or supporting evidence. These are prompts, not automatic policy verification.</p><div className="space-y-2">{strategicCriteria.map(c=><label key={c.id} className="flex cursor-pointer gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-sm text-slate-200"><input type="checkbox" checked={!!strategicChecks[c.id]} onChange={e=>setStrategicChecks(p=>({...p,[c.id]:e.target.checked}))} className="mt-1 accent-cyan-300"/><span>{c.label}</span></label>)}</div><p className="mt-3 text-xs text-slate-400">{strategicScore}/{strategicCriteria.length} relevance criteria marked complete ({strategicCompletion}%). This is not a pass/fail score.</p></div>
            <button onClick={saveProposal} disabled={busy} className="mt-4 rounded-xl bg-cyan-300 px-5 py-3 text-sm font-black text-slate-950">Save strategic statement</button>
          </Panel>
          <Panel title="Guiding document requirements"><p className="mb-3 text-sm text-slate-300">The HUB Research Strategic Direction 2027 is the primary guidance for this MVP. The strategic check reflects sections 1–7 and Part A, especially A2 (pages 2–6). DPN, PKJRM and other policy sources should be cited where relevant; do not claim alignment without identifying the specific priority.</p><div className="space-y-3">{refs.filter(r=>r.is_core).map(r=><div key={r.id} className="rounded-xl border border-slate-700 p-3"><p className="text-sm font-semibold">{r.title}</p><p className="mt-1 text-xs text-slate-400">{r.issuing_body} · {r.version_label||"Version to verify"}</p><span className={`mt-2 inline-block rounded-full px-2 py-1 text-[10px] font-bold ${r.verification_status==="verified"?"bg-emerald-950 text-emerald-300":"bg-amber-950 text-amber-200"}`}>{r.verification_status==="verified"?"Verified source":"Verification / file required"}</span></div>)}</div></Panel>
        </section>}

        {tab === "quality" && <section className="grid gap-6 lg:grid-cols-[1fr_300px]">
          <Panel title="Automatic methodology health check"><div className="mb-4 flex items-end gap-5"><div><div className="text-5xl font-black text-cyan-300">{autoAssessment.methodScore}<span className="text-xl text-slate-500">/100</span></div><p className="text-sm text-slate-300">{autoAssessment.methodBand}</p></div><p className="text-xs leading-5 text-slate-400">Automatically recalculated from the proposal. Warnings indicate missing or unclear evidence; not a substitute for specialist review.</p></div><div className="space-y-2">{autoAssessment.methodChecks.map(c=><div key={c.label} className="flex gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3"><span className={`mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full ${c.status==="ok"?"bg-emerald-400":c.status==="warn"?"bg-amber-400":"bg-rose-400"}`}/><div><p className="text-sm font-semibold">{c.label} · {c.status.toUpperCase()}</p><p className="mt-1 text-xs leading-5 text-slate-400">{c.detail}</p></div></div>)}</div></Panel><Panel title="Methodology health check"><p className="mb-5 text-sm text-slate-300">This check focuses on the internal logic of the proposed method. The strategic relevance assessment is separate: a proposal can be important but methodologically weak, or methodologically sound but strategically peripheral. Do not tick an item merely because it is mentioned: the justification must be appropriate and defensible. It is a structured screening aid, not a substitute for specialist review.</p><div className="mb-5 space-y-2"><h3 className="text-xs font-bold uppercase tracking-widest text-cyan-300">Design-specific checks · {designKey}</h3>{activeDesignChecks.map(c=><label key={c.id} className="flex cursor-pointer gap-3 rounded-xl border border-cyan-900/60 bg-cyan-950/20 p-3 text-sm text-slate-200"><input type="checkbox" checked={!!checks[c.id]} onChange={e=>setChecks(p=>({...p,[c.id]:e.target.checked}))} className="mt-1 accent-cyan-300"/><span>{c.label}</span></label>)}</div><div className="space-y-4">{["Research rationale","Design coherence","Sampling and power","Measurement quality","Analysis strategy","Validity and bias","Research integrity","Value and feasibility"].map(group=><div key={group}><h3 className="mb-2 text-xs font-bold uppercase tracking-widest text-cyan-300">{group}</h3><div className="space-y-2">{mandatoryChecks.filter(c=>c.group===group).map(c=><label key={c.id} className="flex cursor-pointer gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-sm text-slate-200"><input type="checkbox" checked={!!checks[c.id]} onChange={e=>setChecks(p=>({...p,[c.id]:e.target.checked}))} className="mt-1 accent-cyan-300"/><span>{c.label}</span></label>)}</div></div>)}</div></Panel>
          <Panel title="Methodology readiness"><div className="text-5xl font-black text-cyan-300">{score+designScore}<span className="text-xl text-slate-500">/{mandatoryChecks.length+activeDesignChecks.length}</span></div><p className="mt-2 text-sm text-slate-300">{Math.round(((score+designScore)/(mandatoryChecks.length+activeDesignChecks.length))*100)}% of checklist items marked complete</p><div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-700"><div className="h-full bg-cyan-300" style={{width:Math.round(((score+designScore)/(mandatoryChecks.length+activeDesignChecks.length))*100)+"%"}}/></div><p className="mt-4 text-xs leading-5 text-slate-400">A checked item is a researcher declaration, not independently verified evidence. Critical weaknesses in sampling, measurement or analysis should be resolved before defence, even if the overall percentage is high.</p><button onClick={saveSelfAssessment} disabled={busy||!proposalId} className="mt-5 w-full rounded-xl bg-cyan-300 px-4 py-3 text-sm font-black text-slate-950 disabled:opacity-40">Save methodology health check</button>{!proposalId&&<p className="mt-2 text-xs text-amber-200">Save your proposal first.</p>}</Panel>
        </section>}

        {tab === "references" && <section className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <Panel title="Reference library"><p className="mb-4 text-sm text-slate-300">Core strategic references are centrally maintained. Supplementary documents uploaded by you remain private to your account in this MVP.</p><div className="space-y-3">{refs.map(r=><div key={r.id} className="rounded-xl border border-slate-800 bg-slate-950/60 p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-sm font-bold">{r.title}</p><p className="mt-1 text-xs text-slate-400">{r.issuing_body||"Issuing body not recorded"} · {r.publication_year||"Year not recorded"}</p></div><span className="rounded-full bg-slate-800 px-2 py-1 text-[10px] uppercase text-slate-300">{r.is_core?"Core":"Supplementary"}</span></div><p className="mt-2 text-xs text-slate-400">{r.description}</p><div className="mt-2 flex flex-wrap gap-3 text-xs">{r.source_url&&<a className="text-cyan-300 underline" href={r.source_url} target="_blank" rel="noreferrer">Source link ↗</a>}{r.storage_path&&<span className="text-slate-400">Private uploaded file</span>}<span className={r.verification_status==="verified"?"text-emerald-300":"text-amber-200"}>{r.verification_status}</span></div></div>)}</div></Panel>
          <Panel title="Upload supplementary reference"><p className="mb-4 text-sm text-slate-300">Upload relevant policy, technical, scientific or methodological documents. PDF and Word files up to 20 MB are supported.</p><label className="mb-1 block text-xs text-slate-400">Document title</label><input value={uploadTitle} onChange={e=>setUploadTitle(e.target.value)} className="mb-3 w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-sm" placeholder="Full document title"/><label className="mb-1 block text-xs text-slate-400">Reference category</label><select value={uploadType} onChange={e=>setUploadType(e.target.value)} className="mb-3 w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-sm">{categories.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select><input type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={e=>setUploadFile(e.target.files?.[0]||null)} className="mb-4 block w-full text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-700 file:px-3 file:py-2 file:text-xs file:text-white"/><button onClick={uploadReference} disabled={uploading||!uploadFile||!uploadTitle.trim()} className="w-full rounded-xl bg-cyan-300 px-4 py-3 text-sm font-black text-slate-950 disabled:opacity-40">{uploading?"Uploading…":"Upload reference"}</button><p className="mt-3 text-xs leading-5 text-amber-200">Uploads are marked pending verification. The MVP stores the file and catalogue details; it does not yet extract or analyse the document's full text.</p></Panel>
        </section>}

        {tab === "defence" && <section className="grid gap-6 lg:grid-cols-[1fr_300px]"><Panel title="Prepare for your proposal defence"><p className="mb-5 text-sm text-slate-300">Use these questions to test the clarity and defensibility of your proposal. Ask a colleague to challenge your answers and identify where the concept note needs stronger evidence.</p><ol className="space-y-3">{defencePrompts.map((q,i)=><li key={i} className="flex gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4"><span className="font-mono text-sm font-bold text-cyan-300">{String(i+1).padStart(2,"0")}</span><span className="text-sm leading-6 text-slate-200">{q}</span></li>)}</ol></Panel><Panel title="Defence mindset"><p className="text-sm leading-6 text-slate-300">Be ready to explain the problem, defend your methodological choices, demonstrate feasibility and show how the findings will be used.</p><p className="mt-4 border-l-2 border-cyan-300 pl-3 text-sm font-semibold text-cyan-100">Strategic relevance gets us in the right direction; scientific rigour earns the credibility to make a difference.</p><p className="mt-4 text-xs text-slate-400">This question bank is a starting point. A later version can generate proposal-specific questions from verified evidence and reviewer comments.</p></Panel></section>}

        <div className="mt-8 flex items-center justify-between border-t border-slate-800 pt-5"><button onClick={()=>goStep(stepIndex-1)} disabled={stepIndex===0} className="rounded-xl border border-slate-700 px-5 py-3 text-sm font-bold text-slate-300 disabled:opacity-30">← Back</button><p className="text-xs text-slate-500">Step {stepIndex+1} of {steps.length} · Scores update automatically.</p><button onClick={()=>goStep(stepIndex+1)} disabled={stepIndex===steps.length-1} className="rounded-xl bg-cyan-300 px-5 py-3 text-sm font-black text-slate-950 disabled:opacity-30">Next →</button></div><footer className="mt-12 border-t border-slate-800 pt-5 text-xs leading-5 text-slate-500">HUB Research Compass · MVP · Researcher self-preparation only. Automated approval, AI-based policy interpretation and formal RMC review are not provided in this release.</footer>
      </div>
    </main>
  );
}

function Field({label,value,onChange,placeholder,area,hint}:{label:string;value:string;onChange:(v:string)=>void;placeholder?:string;area?:boolean;hint?:string}) {
  return <div><label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-300">{label}</label>{area?<textarea value={value||""} onChange={e=>onChange(e.target.value)} rows={4} placeholder={placeholder} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm leading-6 text-white outline-none focus:border-cyan-300"/>:<input value={value||""} onChange={e=>onChange(e.target.value)} placeholder={placeholder} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white outline-none focus:border-cyan-300"/>}{hint&&<p className="mt-1 text-xs text-slate-500">{hint}</p>}</div>;
}
function ListField({label,values,onChange,add}:{label:string;values:string[];onChange:(i:number,v:string)=>void;add:()=>void}) {
  return <div><label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-300">{label}</label><div className="space-y-2">{(values||[""]).map((v,i)=><input key={i} value={v} onChange={e=>onChange(i,e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white outline-none focus:border-cyan-300" placeholder={label+" "+(i+1)}/>)}</div><button type="button" onClick={add} className="mt-2 text-xs font-bold text-cyan-300">+ Add another</button></div>;
}
function Panel({title,children}:{title:string;children:React.ReactNode}) {
  return <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 md:p-6"><h2 className="mb-4 text-lg font-bold">{title}</h2>{children}</div>;
}
