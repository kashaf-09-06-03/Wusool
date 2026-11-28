"use client";
import { useEffect, useState } from "react";
import clsx from "clsx";
import { Delete } from "lucide-react";
import { studyLog } from "./kit";

/** Safe arithmetic: numbers, + − × ÷, parentheses, decimals, %. No eval. */
export function calc(expr: string): number | null {
  const s = expr.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/,/g, "").replace(/\s+/g, "");
  let i = 0;
  const peek = () => s[i];
  const num = (): number | null => {
    const m = s.slice(i).match(/^\d*\.?\d+/);
    if (!m) return null;
    i += m[0].length;
    let v = Number(m[0]);
    if (peek() === "%") (i++, (v = v / 100));
    return v;
  };
  const factor = (): number | null => {
    if (peek() === "-") return (i++, ((v) => (v === null ? null : -v))(factor()));
    if (peek() === "+") return (i++, factor());
    if (peek() === "(") {
      i++;
      const v = expr1();
      if (peek() === ")") i++;
      return v;
    }
    return num();
  };
  const term = (): number | null => {
    let v = factor();
    while (v !== null && (peek() === "*" || peek() === "/")) {
      const op = s[i++];
      const r = factor();
      if (r === null) return null;
      v = op === "*" ? v * r : r === 0 ? null : v / r;
    }
    return v;
  };
  const expr1 = (): number | null => {
    let v = term();
    while (v !== null && (peek() === "+" || peek() === "-")) {
      const op = s[i++];
      const r = term();
      if (r === null) return null;
      v = op === "+" ? v + r : v - r;
    }
    return v;
  };
  if (!s) return null;
  const v = expr1();
  return v !== null && i === s.length && Number.isFinite(v) ? v : null;
}

const fmt = (n: number) => (Math.abs(n - Math.round(n)) < 1e-9 ? Math.round(n).toLocaleString("en-US") : n.toLocaleString("en-US", { maximumFractionDigits: 4 }));

const KEYS = ["C", "(", ")", "÷", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "%", "0", ".", "="];

export function Calculator({ tape, setTape }: { tape: { expr: string; result: number }[]; setTape: (t: { expr: string; result: number }[]) => void }) {
  const [expr, setExpr] = useState("");
  const preview = calc(expr);
  const press = (k: string) => {
    if (k === "C") return setExpr("");
    if (k === "=") {
      const r = calc(expr);
      if (r === null) return;
      setTape([{ expr, result: r }, ...tape].slice(0, 60));
      studyLog("calc", { expr: expr.slice(0, 120), result: r });
      setExpr(String(Math.round(r * 10000) / 10000));
      return;
    }
    setExpr((e) => e + k);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT")) return;
      if (/^[\d.()%]$/.test(e.key)) press(e.key);
      else if (e.key === "+") press("+");
      else if (e.key === "-") press("−");
      else if (e.key === "*") press("×");
      else if (e.key === "/") (e.preventDefault(), press("÷"));
      else if (e.key === "Enter" || e.key === "=") (e.preventDefault(), press("="));
      else if (e.key === "Backspace") setExpr((x) => x.slice(0, -1));
      else if (e.key === "Escape") setExpr("");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  return (
    <div>
      <div className="rounded-[18px] bg-ink p-3 text-right text-white">
        <div className="min-h-[22px] break-all text-[15px] text-white/70" aria-live="polite">
          {expr || "0"}
        </div>
        <div className="mt-0.5 text-[28px] font-semibold tabular-nums">{preview !== null ? fmt(preview) : expr ? "…" : "0"}</div>
      </div>
      <div className="mt-2 grid grid-cols-4 gap-1.5" role="group" aria-label="Calculator keys">
        {KEYS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => press(k)}
            aria-label={k === "C" ? "Clear" : k === "−" ? "minus" : k === "×" ? "times" : k === "÷" ? "divide" : k === "=" ? "equals" : k}
            className={clsx(
              "h-12 rounded-[14px] text-[19px] font-semibold active:scale-95",
              k === "=" ? "bg-blue text-white" : /[÷×−+]/.test(k) ? "bg-blue-tint text-blue" : k === "C" ? "bg-pink-tint text-pink-text" : "bg-paper-warm text-ink",
            )}
          >
            {k}
          </button>
        ))}
      </div>
      <button type="button" onClick={() => setExpr((x) => x.slice(0, -1))} className="mt-1.5 flex h-10 w-full items-center justify-center gap-1.5 rounded-[14px] bg-paper-warm text-[14px]" aria-label="Delete last character">
        <Delete size={16} /> Delete
      </button>
      {tape.length > 0 && (
        <div className="mt-3">
          <p className="t-caption text-ink-2">History · tap a result to use it</p>
          <ul className="mt-1 max-h-48 space-y-1 overflow-y-auto">
            {tape.map((t, i) => (
              <li key={i}>
                <button type="button" onClick={() => setExpr((x) => x + String(Math.round(t.result * 10000) / 10000))} className="flex w-full justify-between gap-3 rounded-[10px] px-2 py-1 text-left text-[14px] hover:bg-paper-warm">
                  <span className="truncate text-ink-2">{t.expr} =</span>
                  <span className="font-semibold tabular-nums">{fmt(t.result)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
