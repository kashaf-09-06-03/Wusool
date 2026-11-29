"use client";
import { useState } from "react";
import { Button } from "@/components/ui";
import { nameOf, TextArea } from "./kit";
import { SCENARIOS, type ScenarioId } from "@/lib/study";

/** T5: "why do I owe this much?" Asked in both conditions (inside Wusool, it lives in the Study tab). */
export function ExplainForm({ scen, onSubmit, busy, err }: { scen: ScenarioId; onSubmit: (v: { amount: number | null; payee: string | null; reason: string }) => void; busy: boolean; err: string | null }) {
  const s = SCENARIOS[scen];
  const who = nameOf(scen, s.explainer.personId);
  const [amount, setAmount] = useState("");
  const [payee, setPayee] = useState("");
  const [reason, setReason] = useState("");
  return (
    <div>
      <div className="rounded-[18px] bg-[#e7ffdb] p-3 ring-1 ring-[#bfe8a8]">
        <p className="text-[12px] font-semibold text-[#128c7e]">{who} · just now</p>
        <p className="t-body mt-0.5">yaar why do I owe this much? 😅</p>
      </div>
      <p className="t-body-s mt-3">Reply to {who}. Look it up in Wusool: no maths needed, the amounts are all in the app.</p>
      <div className="mt-3 flex items-center gap-2">
        <label className="t-body-s w-40 font-medium" htmlFor="ex-amt">
          {who} pays in total
        </label>
        <div className="flex h-11 flex-1 items-center rounded-[12px] border-[1.5px] border-line-strong px-2">
          <span className="mr-1 text-[13px] text-ink-2">PKR</span>
          <input id="ex-amt" inputMode="numeric" className="w-full bg-transparent text-[16px] outline-none" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))} />
        </div>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <label className="t-body-s w-40 font-medium" htmlFor="ex-to">
          Mainly to
        </label>
        <select id="ex-to" className="h-11 flex-1 rounded-[12px] border-[1.5px] border-line-strong bg-paper px-2 text-[15px]" value={payee} onChange={(e) => setPayee(e.target.value)}>
          <option value="">Choose…</option>
          {s.members
            .filter((m) => m.id !== s.explainer.personId)
            .map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
        </select>
      </div>
      <TextArea label={`What would you tell ${who}? (one or two lines on what the amount is made of)`} value={reason} onChange={setReason} rows={3} />
      {err && <p className="mt-2 text-pink-text">{err}</p>}
      <Button full loading={busy} disabled={!amount || !payee || reason.trim().length < 3} onClick={() => onSubmit({ amount: Number(amount), payee, reason })}>
        Send reply
      </Button>
      <button type="button" className="t-caption mt-3 block w-full text-center text-ink-2 underline" onClick={() => onSubmit({ amount: null, payee: null, reason: "(skipped: couldn’t tell)" })}>
        I can’t tell from what I have
      </button>
    </div>
  );
}

