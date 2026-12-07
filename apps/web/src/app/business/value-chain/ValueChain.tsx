"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertCircle, ArrowRight, CheckCircle2, Circle, CircleDashed, CircleDot, Play } from "lucide-react";
import { SectionLabel, StatusPill } from "@/components/ui";
import { branchOf, companyBranches, shortDate, type OpEntry } from "@/lib/business";
import { useBusiness } from "@/lib/businessStore";
import { euro } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { functionOf, HQ, processes, processOf, stateAt, type OpsView } from "@/lib/matrix";
import { casesOf, sideRuns, stageSignals, type CaseKind, type ChainCase } from "@/lib/ops/cases";
import { chainFor, inModel, labelOf, type Stage } from "@/lib/ops/design/chain";
import type { BusinessModel } from "@/lib/ops/types";
import { BranchSelect, Field, inp, Kpi, useHashParam } from "../parts";

// Value chain (SEC-06.14): what the company sells (the business model), the stages a sale goes through
// (lib/ops/design/chain.ts) and every case, one sale each, moving along them (lib/ops/cases.ts). The screen only reads
// the Business Journey and calls the store's setModel, openCase and advanceCase. Before a case advances it shows what
// the store will write: the stage's processes closed for that client, the events fired and the runs it opens in other
// functions. Deep link #case=<id>. Spec: §5.17.

const btn = "hud-label border border-line px-2.5 py-1.5 hover:border-live disabled:opacity-40";
const primary = "hud-label border border-live bg-live/10 px-2.5 py-1.5 text-live hover:bg-live/20 disabled:opacity-40";
const seg = (on: boolean) => `hud-label px-2.5 py-1.5 disabled:opacity-40 ${on ? "bg-live/15 text-live" : "text-label-2 hover:text-label"}`;

const models: { id: BusinessModel; label: string; short: string }[] = [
  { id: "both", label: "Services and products", short: "Both" },
  { id: "service", label: "Services only", short: "Services" },
  { id: "product", label: "Products only", short: "Products" },
];
const modelOf = (m: BusinessModel) => models.find((x) => x.id === m)!;
const kinds: CaseKind[] = ["service", "product"];
const kindName: Record<CaseKind, string> = { service: "Service", product: "Product" };
const isSample = (c: ChainCase) => c.id.startsWith("seed-");
// Where a process runs for a branch: at HQ when it is central (the store does the same).
const at = (p: { central?: boolean }, branchId: string) => (p.central ? HQ : branchId);
const pad = (n: number) => String(n).padStart(2, "0");

interface Draft { kind: CaseKind; branchId: string; client: string; value: string; from: "attract" | "propose" }
const blank: Draft = { kind: "service", branchId: companyBranches[0].id, client: "", value: "", from: "attract" };

export default function ValueChain() {
  const { log, ops, setModel, openCase, advanceCase } = useBusiness();
  const cases = casesOf(log);
  const open = cases.filter((c) => c.next).sort((a, b) => b.opened.localeCompare(a.opened));
  const closed = cases.filter((c) => !c.next);
  const [selected, select] = useHashParam("case");
  const [draft, setDraft] = useState<Draft>(blank);
  const [chainKind, setChainKind] = useState<CaseKind>("service");

  const out = processes.filter((p) => !inModel(p.scope, ops.model));
  const only = (k: CaseKind) => processes.filter((p) => p.scope === k).length;
  const collected = cases.filter((c) => c.done.includes("collect")).reduce((s, c) => s + c.value, 0);
  const missing = !!selected && !cases.some((c) => c.id === selected);

  const submit = () => {
    const value = Math.round(Number(draft.value));
    if (!draft.client.trim() || !(value > 0) || !inModel(draft.kind, ops.model)) return;
    haptic("success");
    const id = openCase(draft.kind, draft.branchId, draft.client.trim(), value, draft.from);
    setDraft({ ...blank, kind: draft.kind, branchId: draft.branchId });
    select(id);
  };
  const upsell = (c: ChainCase) => {
    haptic("selection");
    setDraft({ kind: c.kind, branchId: c.branchId, client: c.client, value: "", from: "propose" });
    document.getElementById("open-case")?.scrollIntoView({ block: "center" });
  };
  const pick = (id: string) => { haptic("selection"); select(selected === id ? null : id); };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Open cases" value={`${open.length}`} sub={`${closed.length} through every stage`} />
        <Kpi label="In the pipeline" value={euro(open.reduce((s, c) => s + c.value, 0))} sub="Open case value · sample data" />
        <Kpi label="Collected" value={euro(collected)} sub="Cases past Collect · sample data" />
        <Kpi label="Business model" value={modelOf(ops.model).short} sub={out.length ? `${out.length} processes N/A` : "Every process applies"} />
      </div>

      <section className="space-y-2" aria-label="Business model">
        <SectionLabel code="01">Business model · what the company sells</SectionLabel>
        <div className="glass space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div role="radiogroup" aria-label="Business model" className="flex flex-wrap border border-line p-0.5">
              {models.map((m) => (
                <button key={m.id} role="radio" aria-checked={ops.model === m.id} className={seg(ops.model === m.id)}
                  onClick={() => { if (m.id === ops.model) return; haptic("success"); setModel(m.id); }}>{m.label}</button>
              ))}
            </div>
            <span className="font-mono text-[10.5px] uppercase text-label-3">A change writes a model entry on the Business Journey</span>
          </div>
          <p className="text-sm text-label-2">
            What it changes: a process outside the model is N/A at every branch (the Operating matrix shows it as –), and the event
            flow skips it, so when a run finishes <span className="font-mono text-label">fire()</span> starts no run of a process the
            company does not need. Services only turns off {only("product")} product processes; Products only turns off {only("service")} service processes.
          </p>
          <div className="space-y-1.5">
            <p className="hud-label text-label-3">Outside the model now · {out.length || "none"}</p>
            {out.length > 0 && (
              <ul className="flex flex-wrap gap-1.5">
                {out.map((p) => (
                  <li key={p.id}>
                    <Link href={`/business/processes/${p.id}`} className="inline-flex items-center gap-1.5 border border-line px-1.5 py-0.5 text-[11px] text-label-2 hover:border-live hover:text-live">
                      <span className="num">– {p.code}</span><span>{p.title}</span><span className="hud-label text-label-3">N/A</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      <section className="space-y-2" aria-label="Cases">
        <SectionLabel code="02">Cases · one sale each</SectionLabel>
        {missing && (
          <p className="glass flex items-start gap-2 p-3 text-sm text-label-2">
            <AlertCircle size={14} className="mt-0.5 shrink-0 text-watch" aria-hidden />
            <span><span className="hud-label text-watch">Not found · </span>Case {selected} is not on this session&apos;s Business Journey. Cases opened here live in memory; a full reload resets them.</span>
          </p>
        )}
        {cases.length === 0 && <p className="glass p-4 text-sm text-label-2">No cases yet. Open one below.</p>}
        {[...open, ...closed].map((c) => (
          <CaseCard key={c.id} c={c} log={log} ops={ops} selected={selected === c.id} onSelect={() => pick(c.id)}
            onAdvance={() => advanceCase(c.id)} onUpsell={() => upsell(c)} />
        ))}
        <OpenCase draft={draft} setDraft={setDraft} model={ops.model} onOpen={submit} />
      </section>

      <section className="space-y-2" aria-label="The chain">
        <SectionLabel code="03">The chain · stage by stage</SectionLabel>
        <div className="flex flex-wrap items-center gap-2">
          <div role="radiogroup" aria-label="Chain" className="flex flex-wrap border border-line p-0.5">
            {kinds.map((k) => (
              <button key={k} role="radio" aria-checked={chainKind === k} className={seg(chainKind === k)}
                onClick={() => { haptic("selection"); setChainKind(k); }}>{kindName[k]}s · {chainFor(k).length} stages</button>
            ))}
          </div>
          {!inModel(chainKind, ops.model) && <StatusPill status="watch" text="Outside the business model" />}
          <span className="font-mono text-[10.5px] uppercase text-label-3">Finishing a stage fires its events · the one marked → starts the next stage</span>
        </div>
        <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {chainFor(chainKind).map((st, i, all) => (
            <StageCard key={st.id} st={st} n={i + 1} kind={chainKind} next={all[i + 1] ?? null} model={ops.model}
              waiting={open.filter((c) => c.kind === chainKind && c.next?.id === st.id)} onPick={pick} />
          ))}
        </ol>
      </section>
    </div>
  );
}

// ── A case: summary row; selected, its stages and what advancing will write ──

function CaseCard({ c, log, ops, selected, onSelect, onAdvance, onUpsell }: {
  c: ChainCase; log: OpEntry[]; ops: OpsView; selected: boolean; onSelect: () => void; onAdvance: () => void; onUpsell: () => void;
}) {
  const [note, setNote] = useState<string | null>(null);
  const b = branchOf(c.branchId);
  const fits = inModel(c.kind, ops.model);
  const skipped = c.startAt;
  const openEntry = log.find((o) => o.caseId === c.id && o.event === "case-open");

  const advance = (text: string) => {
    haptic("success");
    onAdvance();
    setNote(text);
    // A case that finishes moves to the end of the list: keep it in view.
    setTimeout(() => document.getElementById(`case-${c.id}`)?.scrollIntoView({ block: "nearest" }), 50);
  };

  return (
    <article id={`case-${c.id}`} className={`glass scroll-mt-24 ${selected ? "live" : ""}`}>
      <button onClick={onSelect} aria-expanded={selected} aria-controls={`case-${c.id}-detail`} className="block w-full space-y-2 p-3 text-left">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="min-w-0 flex-1 truncate font-semibold">{c.client}</span>
          <span className="hud-label border border-line px-1 text-label-2">{kindName[c.kind]}</span>
          <span className="num text-[11px] text-label-2" title={b.city}>{b.iata}</span>
          <span className="num text-sm">{euro(c.value)}</span>
          <span className="hud-label text-label-3">{isSample(c) ? "Sample" : "Entered"}</span>
          {!fits && <StatusPill status="watch" text="Outside model" />}
          {c.next ? <StatusPill status="info" text="Open" /> : <StatusPill status="onTime" text="Complete" />}
        </span>
        <span className="block font-mono text-[10.5px] uppercase text-label-3">
          Opened {shortDate(c.opened)} · {b.city} · {skipped ? "Upsell · from Propose" : "New client · from Attract"}
        </span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="flex min-w-40 flex-1 gap-0.5" aria-hidden>
            {c.chain.map((st, i) => (
              <span key={st.id} title={st.name}
                className={`h-2 flex-1 ${i < skipped ? "border border-dashed border-line" : c.done.includes(st.id) ? "bg-live" : c.next?.id === st.id ? "border border-live" : "border border-line"}`} />
            ))}
          </span>
          <span className="num text-[11px] text-label-2">{c.done.length}/{c.chain.length} stages{skipped ? ` · ${skipped} skipped` : ""}</span>
          {c.next ? (
            <span className="hud-label inline-flex items-center gap-1 text-live"><CircleDot size={12} aria-hidden />Next · {c.next.name}</span>
          ) : (
            <span className="hud-label inline-flex items-center gap-1 text-on-time"><CheckCircle2 size={12} aria-hidden />Every stage done</span>
          )}
        </span>
      </button>

      {note && !selected && <p className="border-t border-line px-3 py-2 font-mono text-[10.5px] uppercase text-on-time">Recorded · {note}</p>}

      {selected && (
        <div id={`case-${c.id}-detail`} className="space-y-4 border-t border-line p-3">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <StageList c={c} log={log} />
            {c.next ? <Advance c={c} st={c.next} ops={ops} fits={fits} onAdvance={advance} /> : (
              <div className="space-y-2">
                <p className="hud-label inline-flex items-center gap-1.5 text-on-time"><CheckCircle2 size={13} aria-hidden />Every stage done</p>
                <p className="text-sm text-label-2">Retain and grow fired <span className="text-label">{labelOf("upsell.found")}</span>: the next sale to {c.client} starts at Propose, as an upsell.</p>
                <button className={primary} onClick={onUpsell}>Open an upsell for {c.client} ↓</button>
              </div>
            )}
          </div>
          {note && <p className="font-mono text-[10.5px] uppercase text-on-time">Recorded · {note}</p>}
          <Started c={c} log={log} ops={ops} />
          {openEntry && <Link href={`/business/journey#op=${openEntry.id}`} className="hud-label text-live">On the Business Journey →</Link>}
        </div>
      )}
    </article>
  );
}

function StageList({ c, log }: { c: ChainCase; log: OpEntry[] }) {
  const dates = new Map(log.filter((o) => o.caseId === c.id && o.event === "stage" && o.stage).map((o) => [o.stage!, o.date]));
  return (
    <div className="space-y-1.5">
      <p className="hud-label text-label-3">{kindName[c.kind]} chain</p>
      <ol className="space-y-1">
        {c.chain.map((st, i) => {
          const done = c.done.includes(st.id), next = c.next?.id === st.id, date = dates.get(st.id);
          const s = i < c.startAt ? { Icon: CircleDashed, label: "Skipped · upsell", tone: "text-label-3" }
            : done ? { Icon: CheckCircle2, label: date ? `Done · ${shortDate(date)}` : "Done", tone: "text-on-time" }
            : next ? { Icon: CircleDot, label: "Next", tone: "text-live" }
            : { Icon: Circle, label: "To do", tone: "text-label-3" };
          return (
            <li key={st.id} className="flex items-center gap-2 text-[12px]">
              <span className="num w-5 shrink-0 text-label-3">{pad(i + 1)}</span>
              <s.Icon size={13} className={`shrink-0 ${s.tone}`} aria-hidden />
              <span className={`min-w-0 flex-1 truncate ${next ? "text-live" : done ? "" : "text-label-2"}`}>{st.name}</span>
              <span className={`num shrink-0 text-[10.5px] uppercase ${s.tone}`}>{s.label}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// What advanceCase will write, read with the same rules the store uses: every process of the stage closes a run for
// this client (at HQ when central), the stage fires its events, and every process outside the chain that listens to
// them opens a run, unless one is already open there.
function Advance({ c, st, ops, fits, onAdvance }: { c: ChainCase; st: Stage; ops: OpsView; fits: boolean; onAdvance: (note: string) => void }) {
  const closes = st.processes.map((id) => { const p = processOf(id), where = at(p, c.branchId); return { p, where, na: stateAt(where, id, ops) === "N/A" }; });
  const runs = sideRuns(st.id, c.kind).map(({ event, p }) => {
    const where = at(p, c.branchId);
    return { event, p, where, skip: [...ops.open.values()].some((o) => o.procId === p.id && o.branchId === where), na: stateAt(where, p.id, ops) === "N/A" };
  });
  const starts = runs.filter((r) => !r.skip).length;
  const fired = stageSignals[st.id] ?? [];
  const note = `${st.name} done · ${closes.length} process${closes.length === 1 ? "" : "es"} closed · ${starts} run${starts === 1 ? "" : "s"} started in other functions`;

  return (
    <div className="space-y-3">
      <div className="space-y-0.5">
        <p className="hud-label text-live">Advance · {st.name}</p>
        <p className="text-sm text-label-2">{st.does}</p>
      </div>

      <div className="space-y-1">
        <p className="hud-label text-label-3">Closes for {c.client} · {closes.length}</p>
        <ul className="space-y-1">
          {closes.map(({ p, where, na }) => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]">
              <Link href={`/business/processes/${p.id}#branch=${where}`} className="min-w-0 flex-1 truncate hover:text-live"><span className="num text-label-2">{p.code}</span> · {p.title}</Link>
              <span className="num text-[10.5px] text-label-3">{branchOf(where).iata}</span>
              <span className="hud-label inline-flex items-center gap-1 text-on-time"><CheckCircle2 size={11} aria-hidden />Closes</span>
              {na && <span className="hud-label inline-flex items-center gap-1 text-watch"><AlertCircle size={11} aria-hidden />N/A at {branchOf(where).iata}</span>}
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-1">
        <p className="hud-label text-label-3">Fires · {fired.length}</p>
        <p className="flex flex-wrap gap-1">
          {fired.map((e) => <span key={e} className={`border px-1.5 py-0.5 font-mono text-[10.5px] ${e === st.emits ? "border-live/60 text-live" : "border-line text-label-2"}`}>{e === st.emits ? "→ " : ""}{labelOf(e)}</span>)}
        </p>
      </div>

      <div className="space-y-1">
        <p className="hud-label text-label-3">Starts in other functions · {starts}</p>
        {runs.length === 0 && <p className="text-[12px] text-label-3">No process outside the chain listens to these events.</p>}
        <ul className="space-y-1">
          {runs.map(({ event, p, where, skip, na }) => (
            <li key={`${event}:${p.id}`} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]">
              <Link href={`/business/processes/${p.id}#branch=${where}`} className="min-w-0 flex-1 truncate hover:text-live"><span className="num text-label-2">{p.code}</span> · {p.title}</Link>
              <span className="num text-[10.5px] text-label-3">{branchOf(where).iata} · on {labelOf(event)}</span>
              {skip ? <span className="hud-label inline-flex items-center gap-1 text-label-3"><CircleDot size={11} aria-hidden />Already open · not started</span>
                : <span className="hud-label inline-flex items-center gap-1 text-live"><Play size={11} aria-hidden />Starts</span>}
              {na && <span className="hud-label inline-flex items-center gap-1 text-watch"><AlertCircle size={11} aria-hidden />N/A at {branchOf(where).iata}</span>}
            </li>
          ))}
        </ul>
      </div>

      {!fits && (
        <p className="flex items-start gap-1.5 text-[12px] text-label-2">
          <AlertCircle size={13} className="mt-0.5 shrink-0 text-watch" aria-hidden />
          <span><span className="hud-label text-watch">Outside the model · </span>{kindName[c.kind]}s are not in the business model; advancing still writes these entries.</span>
        </p>
      )}
      <button className={primary} onClick={() => onAdvance(note)}>Advance · {st.name} done</button>
    </div>
  );
}

// Runs this case opened in other functions, read back from the journal (open until someone closes them).
function Started({ c, log, ops }: { c: ChainCase; log: OpEntry[]; ops: OpsView }) {
  const started = log.filter((o) => o.caseId === c.id && o.event === "run-start" && o.procId);
  return (
    <div className="space-y-1">
      <p className="hud-label text-label-3">Runs this case started · {started.length}</p>
      {started.length === 0 && <p className="text-[12px] text-label-3">None yet: advancing a stage opens them.</p>}
      <ul className="space-y-1">
        {started.map((o) => {
          const p = processOf(o.procId!), running = !!o.runId && ops.open.has(o.runId);
          return (
            <li key={o.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]">
              <Link href={`/business/processes/${p.id}#branch=${o.branchId}`} className="min-w-0 flex-1 truncate hover:text-live"><span className="num text-label-2">{p.code}</span> · {p.title}</Link>
              <span className="num text-[10.5px] text-label-3">{branchOf(o.branchId).iata}</span>
              <StatusPill status={running ? "info" : "onTime"} text={running ? "Running" : "Done"} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ── Open a case: a new client from Attract, or an upsell from Propose ──

function OpenCase({ draft, setDraft, model, onOpen }: { draft: Draft; setDraft: (d: Draft) => void; model: BusinessModel; onOpen: () => void }) {
  const value = Number(draft.value);
  const kindOk = inModel(draft.kind, model);
  const ok = draft.client.trim().length > 0 && value > 0 && kindOk;
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  return (
    <form id="open-case" className="glass scroll-mt-24 space-y-3 p-4" onSubmit={(e) => { e.preventDefault(); onOpen(); }}>
      <p className="hud-label text-live">Open a case</p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Field label="Kind">
          <select className={inp} value={draft.kind} onChange={(e) => set({ kind: e.target.value as CaseKind })}>
            {kinds.map((k) => <option key={k} value={k} disabled={!inModel(k, model)}>{kindName[k]}{inModel(k, model) ? "" : " · outside the model"}</option>)}
          </select>
        </Field>
        <Field label="Branch"><BranchSelect value={draft.branchId} onChange={(v) => set({ branchId: v })} /></Field>
        <Field label="Client"><input className={inp} value={draft.client} maxLength={60} placeholder="Company name" onChange={(e) => set({ client: e.target.value })} /></Field>
        <Field label="Value · €"><input className={inp} type="number" inputMode="numeric" min={1} value={draft.value} placeholder="0" onChange={(e) => set({ value: e.target.value })} /></Field>
        <Field label="Starts at">
          <select className={inp} value={draft.from} onChange={(e) => set({ from: e.target.value as Draft["from"] })}>
            <option value="attract">Attract · a new client</option>
            <option value="propose">Propose · an upsell</option>
          </select>
        </Field>
        <div className="flex items-end gap-2">
          <button type="submit" className={primary} disabled={!ok}>Open case</button>
          {!!(draft.client || draft.value) && <button type="button" className={btn} onClick={() => setDraft({ ...blank, kind: kindOk ? draft.kind : blank.kind })}>Clear</button>}
        </div>
      </div>
      {!kindOk && (
        <p className="flex items-start gap-1.5 text-[12px] text-label-2">
          <AlertCircle size={13} className="mt-0.5 shrink-0 text-watch" aria-hidden />
          <span><span className="hud-label text-watch">Outside the model · </span>{kindName[draft.kind]}s are not in the business model: change it above to sell them.</span>
        </p>
      )}
      <p className="font-mono text-[10.5px] uppercase text-label-3">Writes a case-open entry on the Business Journey · the value is what you enter, for the sample company</p>
    </form>
  );
}

// ── A stage of the chain: its processes, the events it fires, who else joins, and the cases waiting at it ──

function StageCard({ st, n, kind, next, model, waiting, onPick }: {
  st: Stage; n: number; kind: CaseKind; next: Stage | null; model: BusinessModel; waiting: ChainCase[]; onPick: (id: string) => void;
}) {
  const joins = sideRuns(st.id, kind);
  return (
    <li className="glass flex min-w-0 flex-col gap-2 p-3">
      <div className="flex items-start gap-2">
        <span className="num text-label-3">{pad(n)}</span>
        <h3 className="min-w-0 flex-1 font-semibold uppercase tracking-wide">{st.name}</h3>
        {st.scope !== "both" && <span className="hud-label shrink-0 border border-line px-1 text-label-3">{kindName[kind]}s only</span>}
      </div>
      <p className="text-[12px] text-label-2">{st.does}</p>
      <p className="hud-label text-label-3">Lead · {functionOf(st.lead).name}</p>
      <div className="space-y-1">
        <p className="hud-label text-label-3">Processes · {st.processes.length}</p>
        <ul className="space-y-0.5">
          {st.processes.map((id) => {
            const p = processOf(id), off = !inModel(p.scope, model);
            return (
              <li key={id}>
                <Link href={`/business/processes/${id}`} className="flex items-center gap-2 text-[12px] hover:text-live">
                  <span className="num w-14 shrink-0 text-label-2">{p.code}</span>
                  <span className={`min-w-0 flex-1 truncate ${off ? "text-label-3" : ""}`}>{p.title}</span>
                  {off && <span className="num shrink-0 text-[10.5px] text-label-3">– N/A</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="space-y-1">
        <p className="hud-label text-label-3">Fires</p>
        <p className="flex flex-wrap gap-1">
          {(stageSignals[st.id] ?? []).map((e) => (
            <span key={e} className={`border px-1.5 py-0.5 font-mono text-[10.5px] ${e === st.emits ? "border-live/60 text-live" : "border-line text-label-2"}`}>
              {e === st.emits ? "→ " : ""}{labelOf(e)}
            </span>
          ))}
        </p>
        <p className="inline-flex items-center gap-1 font-mono text-[10.5px] uppercase text-label-3">
          <ArrowRight size={11} aria-hidden />{next ? next.name : "Propose · the next sale, as an upsell"}
        </p>
      </div>
      {joins.length > 0 && (
        <div className="space-y-1">
          <p className="hud-label text-label-3">Also starts · {joins.length}</p>
          <p className="flex flex-wrap gap-1">
            {joins.map(({ event, p }) => (
              <Link key={`${event}:${p.id}`} href={`/business/processes/${p.id}`} title={`${p.title} · on ${labelOf(event)}`}
                className="num border border-line px-1.5 py-0.5 text-[10.5px] text-label-2 hover:border-live hover:text-live">{p.code}</Link>
            ))}
          </p>
        </div>
      )}
      <div className="mt-auto border-t border-line pt-2">
        {waiting.length === 0 ? <p className="hud-label text-label-3">No case next here</p> : (
          <p className="flex flex-wrap items-center gap-1.5">
            <span className="hud-label inline-flex items-center gap-1 text-live"><CircleDot size={11} aria-hidden />Next here · {waiting.length}</span>
            {waiting.map((c) => <button key={c.id} onClick={() => onPick(c.id)} className="border border-line px-1.5 py-0.5 text-[11px] hover:border-live hover:text-live">{c.client}</button>)}
          </p>
        )}
      </div>
    </li>
  );
}
