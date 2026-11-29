"use client";
import { useEffect, useId, useState, type ReactNode } from "react";
import clsx from "clsx";
import { Plus, X, ZoomIn } from "lucide-react";
import { SCENARIOS, type ScenarioId } from "@/lib/study";

// ---------------------------------------------------------------------------
// Study state (client)
// ---------------------------------------------------------------------------
export interface StudyCondition {
  pos: number;
  cond: "wusool" | "manual";
  scen: ScenarioId;
  stage: "intro" | "task" | "explain" | "t6" | "questions" | "done";
  startedAt: number | null;
  correctionShownAt: number | null;
  firstResultAt: number | null;
  hasFirstAnswer: boolean;
  answer: { transfers?: Transfer[] } | null;
}
export interface StudyState {
  participant: { code: string; group: string; finished: boolean; withdrawn: boolean } | null;
  step?: { page: "about" | "task" | "final" | "thanks" | "withdrawn"; pos?: number };
  conditions?: StudyCondition[];
  current?: { pos: number; cond: "wusool" | "manual"; scen: ScenarioId; stage: StudyCondition["stage"]; published: boolean } | null;
}
export interface Transfer {
  from: string;
  to: string;
  amount: number;
}

export async function studyPost<T = StudyState>(body: Record<string, unknown>): Promise<T> {
  const res = await fetch("/api/study", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin" });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error?.message ?? "Something went wrong. Please try again.");
  return json as T;
}

/** Client event buffer: page views, visibility, API calls. Flushed every few seconds and on pagehide. */
const buffer: { t: number; type: string; data?: unknown }[] = [];
let bufferPos: number | null = null;
export function studyLog(type: string, data?: unknown) {
  buffer.push({ t: Date.now(), type, data });
  if (buffer.length >= 50) flushStudyLog();
}
export function setStudyLogPos(pos: number | null) {
  if (pos !== bufferPos) flushStudyLog();
  bufferPos = pos;
}
export function flushStudyLog(beacon = false) {
  if (!buffer.length) return;
  const events = buffer.splice(0, buffer.length);
  const body = JSON.stringify({ action: "events", pos: bufferPos, events });
  if (beacon && navigator.sendBeacon) navigator.sendBeacon("/api/study", new Blob([body], { type: "application/json" }));
  else fetch("/api/study", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
}

/** Visibility tracking (time spent in other apps/tabs, e.g. a calculator). */
export function useVisibilityLog(active: boolean) {
  useEffect(() => {
    if (!active) return;
    let hiddenAt: number | null = null;
    const on = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        studyLog("hidden");
        flushStudyLog(true);
      } else if (hiddenAt) {
        studyLog("visible", { hiddenMs: Date.now() - hiddenAt });
        hiddenAt = null;
      }
    };
    const t = setInterval(() => flushStudyLog(), 5000);
    const hide = () => flushStudyLog(true);
    document.addEventListener("visibilitychange", on);
    window.addEventListener("pagehide", hide);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", on);
      window.removeEventListener("pagehide", hide);
      flushStudyLog();
    };
  }, [active]);
}

// ---------------------------------------------------------------------------
// Scenario card
// ---------------------------------------------------------------------------
export const nameOf = (scen: ScenarioId, id: string) => SCENARIOS[scen].members.find((m) => m.id === id)?.name ?? id;

export function ScenarioCard({ scen, compact, onZoom }: { scen: ScenarioId; compact?: boolean; onZoom?: () => void }) {
  const s = SCENARIOS[scen];
  const you = nameOf(scen, s.you);
  const [zoom, setZoom] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      <div className="rounded-[20px] bg-paper-warm p-4 ring-1 ring-line">
        <p className="t-chip text-[11px] uppercase tracking-[0.14em] text-ink-2">Scenario · all names and amounts are made up</p>
        <h3 className="t-h3 mt-1">{s.title}</h3>
        <p className="t-body-s mt-1 text-ink-2">
          You are <b className="text-ink">{you}</b>. Last night six friends went out: {s.members.map((m) => (m.id === s.you ? `you (${m.name})` : m.name)).join(", ")}. Settle the outing so everyone knows what to pay and to whom.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[300px] border-collapse text-left text-[13.5px]">
            <thead>
              <tr className="text-ink-2">
                <th className="py-1 pr-2 font-semibold">Expense</th>
                <th className="py-1 pr-2 font-semibold">Paid by</th>
                <th className="py-1 font-semibold">For</th>
              </tr>
            </thead>
            <tbody>
              {s.expensesCard.map((e) => (
                <tr key={e.what} className="border-t border-line align-top">
                  <td className="py-1.5 pr-2">
                    {e.what}
                    {e.evidence && <span className="block text-[12px] text-ink-3">{e.evidence}</span>}
                  </td>
                  <td className="py-1.5 pr-2">{e.payer}</td>
                  <td className="py-1.5">{e.forWhom}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="t-label mt-3 text-[14px]">Who had what at dinner</p>
        <ul className="mt-1 space-y-0.5 text-[13.5px]">
          {s.dishes.map((d) => (
            <li key={d}>· {d}</li>
          ))}
        </ul>
      </div>
      <div className={clsx("grid gap-2", compact ? "grid-cols-3" : "grid-cols-3")}>
        {s.images.map((im) => (
          <button
            key={im.file}
            type="button"
            onClick={() => {
              setZoom(im.file);
              onZoom?.();
              studyLog("image_zoom", { file: im.file });
            }}
            className="group relative overflow-hidden rounded-[14px] bg-paper ring-1 ring-line"
            aria-label={`Enlarge ${im.label}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/study/${im.file}`} alt={im.label} className="h-28 w-full object-cover object-top" />
            <span className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-white/85 px-1.5 py-1 text-[11px] leading-tight">
              <ZoomIn size={12} /> {im.label}
            </span>
          </button>
        ))}
      </div>
      {zoom && (
        <div role="dialog" aria-label="Image" className="fixed inset-0 z-[90] flex items-start justify-center overflow-auto bg-ink/80 p-3" onClick={() => setZoom(null)}>
          <button type="button" className="fixed right-3 top-3 rounded-full bg-white p-2" aria-label="Close" onClick={() => setZoom(null)}>
            <X size={20} />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/study/${zoom}`} alt="" className="mt-10 max-w-full rounded-lg bg-white" onClick={(e) => e.stopPropagation()} />
        </div>
      )}
    </div>
  );
}

/** The friend's late message, styled like a WhatsApp bubble. */
export function LateMessage({ scen }: { scen: ScenarioId }) {
  const c = SCENARIOS[scen].correction;
  return (
    <div className="rounded-[18px] bg-[#e7ffdb] p-3 ring-1 ring-[#bfe8a8]">
      <p className="text-[12px] font-semibold text-[#128c7e]">{c.from} · group chat · just now</p>
      <p className="t-body mt-0.5">{c.text}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Form widgets
// ---------------------------------------------------------------------------
export function Likert({ label, value, onChange, left, right, points = 7, name }: { label: ReactNode; value: number | undefined; onChange: (v: number) => void; left: string; right: string; points?: number; name: string }) {
  const id = useId();
  return (
    <fieldset className="py-3">
      <legend className="t-body-s font-medium">{label}</legend>
      <div className="mt-2 flex items-center gap-1" role="radiogroup" aria-labelledby={id}>
        {Array.from({ length: points }, (_, i) => i + 1).map((n) => (
          <label key={n} className="flex-1">
            <input type="radio" name={name} value={n} checked={value === n} onChange={() => onChange(n)} className="peer sr-only" aria-label={`${n} of ${points}`} />
            <span className="flex h-10 cursor-pointer items-center justify-center rounded-[10px] text-[14px] font-semibold ring-1 ring-line-strong/50 transition peer-checked:bg-ink peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-blue">{n}</span>
          </label>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[12px] text-ink-2" id={id}>
        <span>{left}</span>
        <span>{right}</span>
      </div>
    </fieldset>
  );
}

/** NASA-TLX scale: 0–100 in steps of 5. Starts untouched (no thumb) so no default anchors the answer. */
export function TlxScale({ label, hint, value, onChange, left, right }: { label: string; hint: string; value: number | undefined; onChange: (v: number) => void; left: string; right: string }) {
  const id = useId();
  return (
    <div className="py-3">
      <label htmlFor={id} className="t-body-s block font-medium">
        {label} <span className="font-normal text-ink-2">· {hint}</span>
      </label>
      <div className="mt-2 flex items-center gap-3">
        <input
          id={id}
          type="range"
          min={0}
          max={100}
          step={5}
          value={value ?? 50}
          onChange={(e) => onChange(Number(e.target.value))}
          onClick={(e) => onChange(Number((e.target as HTMLInputElement).value))}
          className={clsx("tlx h-8 w-full", value === undefined && "untouched")}
          aria-valuetext={value === undefined ? "not answered" : String(value)}
        />
        <span className="w-9 text-right text-[14px] font-semibold tabular-nums">{value ?? "–"}</span>
      </div>
      <div className="flex justify-between text-[12px] text-ink-2">
        <span>{left}</span>
        <span>{right}</span>
      </div>
    </div>
  );
}

export function Choice({ label, options, value, onChange, multi }: { label: ReactNode; options: { v: string; l: string }[]; value: string | string[] | undefined; onChange: (v: string | string[]) => void; multi?: boolean }) {
  const sel = (v: string) => (multi ? Array.isArray(value) && value.includes(v) : value === v);
  return (
    <fieldset className="py-3">
      <legend className="t-body-s font-medium">{label}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.v}
            type="button"
            role={multi ? "checkbox" : "radio"}
            aria-checked={sel(o.v)}
            onClick={() => {
              if (!multi) return onChange(o.v);
              const cur = Array.isArray(value) ? value : [];
              onChange(cur.includes(o.v) ? cur.filter((x) => x !== o.v) : [...cur, o.v]);
            }}
            className={clsx("rounded-full px-3.5 py-2 text-[14px] ring-1 transition", sel(o.v) ? "bg-ink text-white ring-ink" : "bg-paper ring-line-strong/50")}
          >
            {o.l}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function TextArea({ label, value, onChange, placeholder, rows = 3 }: { label: ReactNode; value: string; onChange: (v: string) => void; placeholder?: string; rows?: number }) {
  const id = useId();
  return (
    <div className="py-3">
      <label htmlFor={id} className="t-body-s block font-medium">
        {label}
      </label>
      <textarea id={id} rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className="mt-2 w-full rounded-[14px] border-[1.5px] border-line-strong bg-paper p-3 text-[16px] outline-none focus:border-blue" />
    </div>
  );
}

/** "Who pays whom" editor for the manual condition. */
export function TransferEditor({ scen, value, onChange }: { scen: ScenarioId; value: { from: string; to: string; amount: string }[]; onChange: (v: { from: string; to: string; amount: string }[]) => void }) {
  const members = SCENARIOS[scen].members;
  const set = (i: number, patch: Partial<{ from: string; to: string; amount: string }>) => onChange(value.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const sel = "h-11 min-w-0 flex-1 basis-[38%] rounded-[12px] border-[1.5px] border-line-strong bg-paper px-2 text-[15px]";
  return (
    <div className="space-y-2">
      {value.map((r, i) => (
        <div key={i} className="flex flex-wrap items-center gap-1.5 rounded-[16px] bg-paper-warm p-2 ring-1 ring-line">
          <select aria-label={`Payment ${i + 1}: who pays`} className={sel} value={r.from} onChange={(e) => set(i, { from: e.target.value })}>
            <option value="">Who pays…</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <span className="text-[13px] text-ink-2">pays</span>
          <select aria-label={`Payment ${i + 1}: who receives`} className={sel} value={r.to} onChange={(e) => set(i, { to: e.target.value })}>
            <option value="">whom…</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <div className="flex h-11 min-w-[140px] flex-1 items-center rounded-[12px] border-[1.5px] border-line-strong bg-paper px-2">
            <span className="mr-1 text-[13px] text-ink-2">PKR</span>
            <input aria-label={`Payment ${i + 1}: amount`} inputMode="numeric" className="w-full bg-transparent text-[15px] outline-none" value={r.amount} onChange={(e) => set(i, { amount: e.target.value.replace(/[^\d]/g, "") })} />
          </div>
          <button type="button" aria-label={`Remove payment ${i + 1}`} className="rounded-full p-2 text-ink-2" onClick={() => onChange(value.filter((_, j) => j !== i))}>
            <X size={18} />
          </button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...value, { from: "", to: "", amount: "" }])} className="flex items-center gap-1.5 rounded-full px-3 py-2 text-[14.5px] font-semibold text-blue">
        <Plus size={16} /> Add a payment
      </button>
    </div>
  );
}
