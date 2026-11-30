"use client";
import { useEffect, useId, useState, type ReactNode } from "react";
import clsx from "clsx";
import { X, ZoomIn } from "lucide-react";
import { SCENARIOS, type ScenarioId } from "@/lib/study";

// ---------------------------------------------------------------------------
// Study state (client)
// ---------------------------------------------------------------------------
export interface StudyCondition {
  pos: number;
  cond: "wusool" | "manual";
  scen: ScenarioId;
  stage: "intro" | "explore" | "task" | "questions" | "done";
  startedAt: number | null;
  firstResultAt: number | null;
  answer: { transfers?: Transfer[] } | null;
}
export interface StudyState {
  participant: {
    code: string;
    group: string;
    finished: boolean;
    withdrawn: boolean;
  } | null;
  step?: {
    page: "about" | "task" | "final" | "thanks" | "withdrawn";
    pos?: number;
  };
  conditions?: StudyCondition[];
  current?: {
    pos: number;
    cond: "wusool" | "manual";
    scen: ScenarioId;
    stage: StudyCondition["stage"];
    published: boolean;
    outingId: string | null;
  } | null;
}
export interface Transfer {
  from: string;
  to: string;
  amount: number;
}

export async function studyPost<T = StudyState>(
  body: Record<string, unknown>,
): Promise<T> {
  const res = await fetch("/api/study", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    credentials: "same-origin",
  });
  const json = await res.json().catch(() => null);
  if (!res.ok)
    throw new Error(
      json?.error?.message ?? "Something went wrong. Please try again.",
    );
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
  if (beacon && navigator.sendBeacon)
    navigator.sendBeacon(
      "/api/study",
      new Blob([body], { type: "application/json" }),
    );
  else
    fetch("/api/study", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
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
export const nameOf = (scen: ScenarioId, id: string) =>
  SCENARIOS[scen].members.find((m) => m.id === id)?.name ?? id;

/** The task, always on screen: who's there, who had what, the receipt. Nothing to remember. */
export function ScenarioCard({
  scen,
  compact,
  noImage,
}: {
  scen: ScenarioId;
  compact?: boolean;
  noImage?: boolean;
}) {
  const s = SCENARIOS[scen];
  const [zoom, setZoom] = useState(false);
  return (
    <div
      className={clsx(
        "flex gap-3 rounded-[20px] bg-paper-warm p-3.5 ring-1 ring-line",
        compact ? "flex-col" : "flex-col sm:flex-row",
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="t-chip text-[11px] uppercase tracking-[0.14em] text-ink-2">
          The task · made-up names
        </p>
        <h3 className="t-h3 mt-1">Lunch at {s.title}</h3>
        <p className="t-body-s mt-1 text-ink-2">
          You are <b className="text-ink">{nameOf(scen, s.you)}</b>, out with{" "}
          {s.members
            .filter((m) => m.id !== s.you)
            .map((m) => m.name)
            .join(" and ")}
          .
        </p>
        <ul className="mt-2 space-y-1 text-[14.5px]">
          {s.lines.map((l) => (
            <li key={l} className="flex gap-2">
              <span className="text-ink-3">•</span>
              {l}
            </li>
          ))}
        </ul>
      </div>
      {!noImage && (
        <button
          type="button"
          onClick={() => (
            setZoom(true),
            studyLog("image_zoom", { file: s.image.file })
          )}
          className={clsx(
            "relative shrink-0 overflow-hidden rounded-[14px] bg-paper ring-1 ring-line",
            compact ? "h-36 w-full" : "h-40 w-full sm:h-auto sm:w-36",
          )}
          aria-label={`Enlarge ${s.image.label}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/study/${s.image.file}`}
            alt={s.image.label}
            className="h-full w-full object-cover object-top"
          />
          <span className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-white/85 px-1.5 py-1 text-[11px]">
            <ZoomIn size={12} /> {s.image.label}
          </span>
        </button>
      )}
      {zoom && (
        <div
          role="dialog"
          aria-label="Receipt"
          className="fixed inset-0 z-[90] flex items-start justify-center overflow-auto bg-ink/80 p-3"
          onClick={() => setZoom(false)}
        >
          <button
            type="button"
            className="fixed right-3 top-3 rounded-full bg-white p-2"
            aria-label="Close"
            onClick={() => setZoom(false)}
          >
            <X size={20} />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/study/${s.image.file}`}
            alt=""
            className="mt-10 max-w-full rounded-lg bg-white"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Form widgets
// ---------------------------------------------------------------------------
export function Likert({
  label,
  value,
  onChange,
  left,
  right,
  points = 7,
  name,
}: {
  label: ReactNode;
  value: number | undefined;
  onChange: (v: number) => void;
  left: string;
  right: string;
  points?: number;
  name: string;
}) {
  const id = useId();
  return (
    <fieldset className="py-3">
      <legend className="t-body-s font-medium">{label}</legend>
      <div
        className="mt-2 flex items-center gap-1"
        role="radiogroup"
        aria-labelledby={id}
      >
        {Array.from({ length: points }, (_, i) => i + 1).map((n) => (
          <label key={n} className="flex-1">
            <input
              type="radio"
              name={name}
              value={n}
              checked={value === n}
              onChange={() => onChange(n)}
              className="peer sr-only"
              aria-label={`${n} of ${points}`}
            />
            <span className="flex h-10 cursor-pointer items-center justify-center rounded-[10px] text-[14px] font-semibold ring-1 ring-line-strong/50 transition peer-checked:bg-ink peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-blue">
              {n}
            </span>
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
export function TlxScale({
  label,
  hint,
  value,
  onChange,
  left,
  right,
}: {
  label: string;
  hint: string;
  value: number | undefined;
  onChange: (v: number) => void;
  left: string;
  right: string;
}) {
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
          // A tap on the starting point changes nothing, so no change event fires (and phones may not
          // send a click after a touch): count any tap, release or key press as an answer.
          onClick={(e) => onChange(Number(e.currentTarget.value))}
          onPointerUp={(e) => onChange(Number(e.currentTarget.value))}
          onTouchEnd={(e) => onChange(Number(e.currentTarget.value))}
          onKeyUp={(e) => onChange(Number(e.currentTarget.value))}
          className={clsx("tlx h-8 w-full", value === undefined && "untouched")}
          aria-valuetext={value === undefined ? "not answered" : String(value)}
        />
        <span className="w-9 text-right text-[14px] font-semibold tabular-nums">
          {value ?? "–"}
        </span>
      </div>
      <div className="flex justify-between text-[12px] text-ink-2">
        <span>{left}</span>
        <span>{right}</span>
      </div>
    </div>
  );
}

export function Choice({
  label,
  options,
  value,
  onChange,
  multi,
}: {
  label: ReactNode;
  options: { v: string; l: string }[];
  value: string | string[] | undefined;
  onChange: (v: string | string[]) => void;
  multi?: boolean;
}) {
  const sel = (v: string) =>
    multi ? Array.isArray(value) && value.includes(v) : value === v;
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
              onChange(
                cur.includes(o.v)
                  ? cur.filter((x) => x !== o.v)
                  : [...cur, o.v],
              );
            }}
            className={clsx(
              "rounded-full px-3.5 py-2 text-[14px] ring-1 transition",
              sel(o.v)
                ? "bg-ink text-white ring-ink"
                : "bg-paper ring-line-strong/50",
            )}
          >
            {o.l}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function TextArea({
  label,
  value,
  onChange,
  placeholder,
  rows = 3,
}: {
  label: ReactNode;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  rows?: number;
}) {
  const id = useId();
  return (
    <div className="py-3">
      <label htmlFor={id} className="t-body-s block font-medium">
        {label}
      </label>
      <textarea
        id={id}
        rows={rows}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="mt-2 w-full rounded-[14px] border-[1.5px] border-line-strong bg-paper p-3 text-[16px] outline-none transition-shadow focus:border-blue focus:shadow-[0_0_0_4px_rgba(31,59,255,0.12)]"
      />
    </div>
  );
}
