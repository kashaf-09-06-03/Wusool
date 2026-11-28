"use client";
import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { Button, Notice } from "@/components/ui";
import { Choice, LateMessage, Likert, nameOf, ScenarioCard, setStudyLogPos, studyLog, studyPost, TextArea, TlxScale, TransferEditor, useVisibilityLog, type StudyCondition, type StudyState } from "@/components/study/kit";
import { ExplainForm } from "@/components/study/explain";
import { RATINGS_BOTH, RATINGS_WUSOOL, SUS, TLX, UEQS } from "@/components/study/instruments";
import { SCENARIOS, type ScenarioId } from "@/lib/study";

const fetchState = (u: string) => fetch(u, { credentials: "same-origin", cache: "no-store" }).then((r) => r.json() as Promise<StudyState>);

function Frame({ children, step, total = 6 }: { children: React.ReactNode; step?: number; total?: number }) {
  return (
    <div className="flex min-h-dvh justify-center bg-paper-warm sm:py-6">
      <main className="relative w-full max-w-[560px] bg-paper px-5 pb-16 pt-6 sm:rounded-[36px] sm:px-8 sm:shadow-[0_20px_60px_rgba(17,17,20,0.12)]">
        <div className="mb-5 flex items-center justify-between">
          <span className="t-chip text-[11px] uppercase tracking-[0.16em] text-ink-2">Wusool study</span>
          {step !== undefined && (
            <span className="flex gap-1" aria-label={`Step ${step} of ${total}`}>
              {Array.from({ length: total }, (_, i) => (
                <span key={i} className={clsx("h-1.5 w-6 rounded-full", i < step ? "bg-ink" : "bg-line")} />
              ))}
            </span>
          )}
        </div>
        {children}
      </main>
    </div>
  );
}

function useAct(mutate: (s: StudyState) => void) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const act = async (body: Record<string, unknown>) => {
    setBusy(true);
    setErr(null);
    try {
      const s = await studyPost(body);
      mutate(s);
      window.scrollTo({ top: 0 });
      return s;
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong.");
      return null;
    } finally {
      setBusy(false);
    }
  };
  return { act, busy, err };
}

export default function StudyPage() {
  const { data, mutate } = useSWR<StudyState>("/api/study", fetchState, { revalidateOnFocus: true });
  const set = (s: StudyState) => mutate(s, { revalidate: false });
  if (!data) return <Frame>Loading…</Frame>;
  if (!data.participant || data.participant.withdrawn) return <Consent set={set} withdrawn={Boolean(data.participant?.withdrawn)} />;
  const page = data.step!.page;
  if (page === "about") return <About set={set} />;
  if (page === "final") return <Final set={set} />;
  if (page === "thanks") return <Thanks code={data.participant.code} />;
  const c = data.conditions!.find((x) => x.pos === data.step!.pos)!;
  return <Task key={`${c.pos}-${c.stage}`} c={c} set={set} />;
}

// ---------------------------------------------------------------------------
function Consent({ set, withdrawn }: { set: (s: StudyState) => void; withdrawn: boolean }) {
  const [adult, setAdult] = useState(false);
  const [agree, setAgree] = useState(false);
  const { act, busy, err } = useAct(set);
  const source = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("src") : null;
  return (
    <Frame step={0}>
      <h1 className="t-title">Help us test a new way to split bills</h1>
      {withdrawn && <Notice className="mt-4">Your earlier answers were deleted. You can start again if you like.</Notice>}
      <p className="t-body mt-4">
        We’re two HCI students at IBA Karachi comparing two ways of settling a group outing: <b>Wusool</b>, an app prototype, and <b>the way you’d normally do it</b> (calculator, notes, WhatsApp). We’re testing the designs, not you. There are no wrong answers.
      </p>
      <ul className="t-body-s mt-4 space-y-2 rounded-[18px] bg-paper-warm p-4">
        <li>⏱ About <b>30–35 minutes</b>, in one sitting. A laptop or a phone both work.</li>
        <li>🧾 You’ll settle two made-up outings, one each way, then answer short questions after each.</li>
        <li>🧮 Keep a calculator or notes app handy for the “your usual way” part.</li>
        <li>🔒 Everything is synthetic: no real money, no real phone numbers, nothing is sent to anyone.</li>
        <li>📊 We record your answers, how long each step takes and which screens you use. No name is needed; you get a participant code.</li>
        <li>↩️ Taking part is voluntary. You can stop at any time, and the “Withdraw” link at the bottom deletes everything you’ve entered.</li>
        <li>📝 Results are used only for our course project and report. Quotes appear without names.</li>
      </ul>
      <div className="mt-5 space-y-3">
        <label className="flex items-start gap-3 t-body-s">
          <input type="checkbox" className="mt-1 h-5 w-5" checked={adult} onChange={(e) => setAdult(e.target.checked)} /> I am 18 or older.
        </label>
        <label className="flex items-start gap-3 t-body-s">
          <input type="checkbox" className="mt-1 h-5 w-5" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> I’ve read the above and agree to take part.
        </label>
      </div>
      {err && <p className="mt-3 text-pink-text">{err}</p>}
      <div className="mt-6">
        <Button
          full
          disabled={!adult || !agree}
          loading={busy}
          onClick={() =>
            act({ action: "start", adult, agree, source, device: { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio, touch: "ontouchstart" in window || navigator.maxTouchPoints > 0, ua: navigator.userAgent.slice(0, 300), lang: navigator.language } })
          }
        >
          Start
        </Button>
      </div>
      <p className="t-caption mt-4 text-ink-2">Questions? Contact the researchers, Rejaa Ahmed and Kashaf Saleem.</p>
    </Frame>
  );
}

// ---------------------------------------------------------------------------
function About({ set }: { set: (s: StudyState) => void }) {
  const [d, setD] = useState<Record<string, string | string[] | number>>({});
  const u = (k: string) => (v: string | string[] | number) => setD((x) => ({ ...x, [k]: v }));
  const { act, busy, err } = useAct(set);
  const ok = ["age", "student", "frequency", "app_experience", "attention"].every((k) => d[k]) && Array.isArray(d.methods) && d.methods.length > 0 && d.math && d.awkward;
  return (
    <Frame step={1}>
      <h1 className="t-title">A bit about you</h1>
      <p className="t-body-s mt-2 text-ink-2">Seven quick questions.</p>
      <Choice label="Age" value={d.age as string} onChange={u("age")} options={["18–20", "21–23", "24–26", "27+"].map((v) => ({ v, l: v }))} />
      <Choice label="Are you a student?" value={d.student as string} onChange={u("student")} options={[{ v: "ug", l: "Undergraduate" }, { v: "pg", l: "Postgraduate" }, { v: "no", l: "Not a student" }]} />
      <Choice label="How often do you split costs with friends after going out?" value={d.frequency as string} onChange={u("frequency")} options={[{ v: "weekly", l: "Weekly or more" }, { v: "monthly2", l: "2–3 times a month" }, { v: "monthly", l: "About monthly" }, { v: "rarely", l: "Rarely" }]} />
      <Choice
        multi
        label="How do you usually work it out? (pick all that apply)"
        value={d.methods as string[]}
        onChange={u("methods")}
        options={[
          { v: "calculator", l: "Phone calculator" },
          { v: "notes", l: "Notes app / paper" },
          { v: "whatsapp", l: "WhatsApp group" },
          { v: "spreadsheet", l: "Spreadsheet" },
          { v: "app", l: "Splitwise / Tricount" },
          { v: "equal", l: "Just split equally" },
          { v: "forget", l: "One person pays and lets it go" },
        ]}
      />
      <Choice label="Have you used a bill-splitting app (e.g. Splitwise)?" value={d.app_experience as string} onChange={u("app_experience")} options={[{ v: "never", l: "Never" }, { v: "tried", l: "Tried it" }, { v: "regular", l: "Use it regularly" }]} />
      <Likert name="math" label="I’m confident doing quick calculations like splitting a bill." value={d.math as number} onChange={u("math")} left="Strongly disagree" right="Strongly agree" />
      <Likert name="awkward" label="Asking friends to pay me back feels awkward." value={d.awkward as number} onChange={u("awkward")} left="Strongly disagree" right="Strongly agree" />
      <Choice label="To show you’re reading, please choose “Sometimes”." value={d.attention as string} onChange={u("attention")} options={["never", "rarely", "sometimes", "often"].map((v) => ({ v, l: v[0].toUpperCase() + v.slice(1) }))} />
      {err && <p className="mt-3 text-pink-text">{err}</p>}
      <div className="mt-6">
        <Button full disabled={!ok} loading={busy} onClick={() => act({ action: "background", data: d })}>
          Continue
        </Button>
      </div>
      <Withdraw />
    </Frame>
  );
}

// ---------------------------------------------------------------------------
function Task({ c, set }: { c: StudyCondition; set: (s: StudyState) => void }) {
  const step = c.pos === 1 ? 2 : 4;
  useEffect(() => setStudyLogPos(c.pos), [c.pos]);
  useVisibilityLog(c.stage === "task" || c.stage === "explain");
  if (c.stage === "questions") return <Questions c={c} set={set} step={step + 1} />;
  if (c.cond === "manual") return <Manual c={c} set={set} step={step} />;
  return <WusoolIntro c={c} set={set} step={step} />;
}

function WusoolIntro({ c, set, step }: { c: StudyCondition; set: (s: StudyState) => void; step: number }) {
  const router = useRouter();
  const { act, busy, err } = useAct(set);
  const you = nameOf(c.scen, SCENARIOS[c.scen].you);
  const go = async () => {
    const s = c.stage === "intro" ? await act({ action: "begin", pos: c.pos }) : true;
    if (s) router.push("/");
  };
  return (
    <Frame step={step}>
      <p className="t-label text-blue">Part {c.pos} of 2 · with Wusool</p>
      <h1 className="t-title mt-1">Settle {SCENARIOS[c.scen].title} using Wusool</h1>
      {c.stage === "intro" ? (
        <>
          <p className="t-body mt-3">Imagine this outing just happened and you ({you}) are settling it for the group. Read the scenario, then do it in the app the way you think it works.</p>
          <div className="mt-4 rounded-[18px] bg-blue-tint p-4">
            <p className="t-label">How Wusool works (30-second read)</p>
            <ol className="t-body-s mt-2 list-decimal space-y-1 pl-5">
              <li>Make an outing and add your 5 friends (use <b>Add manually</b> with just their first names).</li>
              <li>Add the 2 receipts and the ride screenshot. The <b>Study</b> tab on the right edge of the screen has an <b>Attach</b> button for each, so you don’t need to save images. Add the parking too.</li>
              <li>Tell Wusool what happened in your own words (type or speak). Don’t copy the card word for word; say it the way you’d tell a friend.</li>
              <li>Check <b>What Wusool understood</b>, fix anything that’s wrong, choose how to split, then publish.</li>
            </ol>
          </div>
          <p className="t-body-s mt-3 text-ink-2">The scenario stays available in the Study tab the whole time. A friend may message you partway through. When you’ve published, tap <b>I’m done</b> in the Study tab.</p>
        </>
      ) : (
        <Notice className="mt-4">You’ve started this part. Go back to Wusool and finish it; the Study tab is on the right edge of the screen.</Notice>
      )}
      <div className="mt-5">
        <ScenarioCard scen={c.scen} />
      </div>
      {err && <p className="mt-3 text-pink-text">{err}</p>}
      <div className="mt-6">
        <Button full loading={busy} onClick={go}>
          {c.stage === "intro" ? "Start · open Wusool" : "Back to Wusool"}
        </Button>
      </div>
      <Withdraw />
    </Frame>
  );
}

type Row = { from: string; to: string; amount: string };
const toRows = (t?: { from: string; to: string; amount: number }[]) => (t?.length ? t.map((x) => ({ from: x.from, to: x.to, amount: String(x.amount) })) : [{ from: "", to: "", amount: "" }]);

function Manual({ c, set, step }: { c: StudyCondition; set: (s: StudyState) => void; step: number }) {
  const { act, busy, err } = useAct(set);
  const [rows, setRows] = useState<Row[]>(() => toRows(c.answer?.transfers));
  const [cardOpen, setCardOpen] = useState(true);
  const s = SCENARIOS[c.scen];
  const valid = rows.filter((r) => r.from && r.to && r.from !== r.to && Number(r.amount) > 0);
  const incomplete = rows.some((r) => (r.from || r.to || r.amount) && !(r.from && r.to && r.from !== r.to && Number(r.amount) > 0));

  if (c.stage === "explain") return <Explain c={c} set={set} step={step} transfers={c.answer?.transfers ?? []} />;

  return (
    <Frame step={step}>
      <p className="t-label text-pink-text">Part {c.pos} of 2 · your usual way</p>
      <h1 className="t-title mt-1">Settle {s.title} the way you normally would</h1>
      {c.stage === "intro" ? (
        <>
          <p className="t-body mt-3">
            Imagine this outing just happened and you ({nameOf(c.scen, s.you)}) are settling it for the group. Work it out with whatever you normally use: <b>phone calculator, notes, paper or a spreadsheet</b>. Please <b>don’t</b> use a bill-splitting app or an AI chatbot for this part.
          </p>
          <p className="t-body mt-3">When you’re done, enter the payments that settle everything: who pays whom, and how much. Work at your normal pace.</p>
          <div className="mt-5">
            <ScenarioCard scen={c.scen} />
          </div>
          {err && <p className="mt-3 text-pink-text">{err}</p>}
          <div className="mt-6">
            <Button full loading={busy} onClick={() => act({ action: "begin", pos: c.pos })}>
              Start
            </Button>
          </div>
        </>
      ) : (
        <>
          <button type="button" className="t-label mt-4 text-blue" onClick={() => (setCardOpen((v) => !v), studyLog(cardOpen ? "card_close" : "card_open"))}>
            {cardOpen ? "Hide the scenario ▲" : "Show the scenario ▼"}
          </button>
          {cardOpen && (
            <div className="mt-3">
              <ScenarioCard scen={c.scen} />
            </div>
          )}
          {c.hasFirstAnswer && (
            <div className="mt-5 space-y-2">
              <p className="t-label">New message</p>
              <LateMessage scen={c.scen} />
              <p className="t-body-s text-ink-2">Update your payments so they’re right, then submit again.</p>
            </div>
          )}
          <h2 className="t-h3 mt-6">Who pays whom</h2>
          <p className="t-body-s mt-1 text-ink-2">One row per payment. Use whole rupees.</p>
          <div className="mt-3">
            <TransferEditor scen={c.scen} value={rows} onChange={setRows} />
          </div>
          {incomplete && <p className="t-caption mt-2 text-pink-text">Finish or remove the incomplete row.</p>}
          {err && <p className="mt-3 text-pink-text">{err}</p>}
          <div className="mt-6">
            <Button
              full
              disabled={!valid.length || incomplete}
              loading={busy}
              onClick={() => act({ action: "manual", pos: c.pos, final: c.hasFirstAnswer, transfers: valid.map((r) => ({ from: r.from, to: r.to, amount: Number(r.amount) })) })}
            >
              {c.hasFirstAnswer ? "Submit updated payments" : "Submit payments"}
            </Button>
          </div>
        </>
      )}
      <Withdraw />
    </Frame>
  );
}

function Explain({ c, set, step }: { c: StudyCondition; set: (s: StudyState) => void; step: number; transfers: unknown[] }) {
  const { act, busy, err } = useAct(set);
  return (
    <Frame step={step}>
      <p className="t-label text-pink-text">Part {c.pos} of 2 · your usual way</p>
      <h1 className="t-title mt-1">One friend has a question</h1>
      <p className="t-body-s mt-2 text-ink-2">Answer from your own working (your notes, calculator history or paper).</p>
      <div className="mt-4">
        <ExplainForm scen={c.scen} busy={busy} err={err} onSubmit={(v) => act({ action: "explain", pos: c.pos, ...v })} />
      </div>
    </Frame>
  );
}

// ---------------------------------------------------------------------------
function Questions({ c, set, step }: { c: StudyCondition; set: (s: StudyState) => void; step: number }) {
  const { act, busy, err } = useAct(set);
  const w = c.cond === "wusool";
  const [tlx, setTlx] = useState<Record<string, number>>({});
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [sus, setSus] = useState<(number | undefined)[]>(Array(10).fill(undefined));
  const [ueq, setUeq] = useState<(number | undefined)[]>(Array(8).fill(undefined));
  const [open, setOpen] = useState<Record<string, string>>({ hardest: "", unsure: "" });
  const susItems = useMemo(() => SUS(w ? "Wusool" : "this way of doing it"), [w]);
  const ratingKeys = [...RATINGS_BOTH.map((r) => r.key), "seq", ...(w ? RATINGS_WUSOOL.map((r) => r.key) : [])];
  const ok = TLX.every((t) => tlx[t.key] !== undefined) && ratingKeys.every((k) => ratings[k]) && sus.every(Boolean) && (!w || ueq.every(Boolean));
  const missing = !ok;
  return (
    <Frame step={step}>
      <p className={clsx("t-label", w ? "text-blue" : "text-pink-text")}>Part {c.pos} of 2 · {w ? "Wusool" : "your usual way"} · questions</p>
      <h1 className="t-title mt-1">How was that?</h1>
      <p className="t-body-s mt-2 text-ink-2">About the task you just did {w ? "with Wusool" : "your usual way"}. Go with your first reaction.</p>

      <h2 className="t-h3 mt-6">Workload</h2>
      <p className="t-caption text-ink-2">Tap or drag each scale.</p>
      {TLX.map((t) => (
        <TlxScale key={t.key} label={t.label} hint={t.hint} left={t.left} right={t.right} value={tlx[t.key]} onChange={(v) => setTlx((x) => ({ ...x, [t.key]: v }))} />
      ))}

      <h2 className="t-h3 mt-6">The result</h2>
      <Likert name="seq" label="Overall, this task was…" left="Very difficult" right="Very easy" value={ratings.seq} onChange={(v) => setRatings((x) => ({ ...x, seq: v }))} />
      {RATINGS_BOTH.map((r) => (
        <Likert key={r.key} name={r.key} label={r.text} left="Strongly disagree" right="Strongly agree" value={ratings[r.key]} onChange={(v) => setRatings((x) => ({ ...x, [r.key]: v }))} />
      ))}

      <h2 className="t-h3 mt-6">{w ? "Wusool" : "This way of doing it"}</h2>
      {susItems.map((text, i) => (
        <Likert key={i} name={`sus${i}`} points={5} label={text} left="Strongly disagree" right="Strongly agree" value={sus[i]} onChange={(v) => setSus((x) => x.map((y, j) => (j === i ? v : y)))} />
      ))}

      {w && (
        <>
          <h2 className="t-h3 mt-6">Wusool is…</h2>
          {UEQS.map(([l, r], i) => (
            <Likert key={i} name={`ueq${i}`} label={<span className="sr-only">{`${l} to ${r}`}</span>} left={l} right={r} value={ueq[i]} onChange={(v) => setUeq((x) => x.map((y, j) => (j === i ? v : y)))} />
          ))}
          {RATINGS_WUSOOL.map((r) => (
            <Likert key={r.key} name={r.key} label={r.text} left="Strongly disagree" right="Strongly agree" value={ratings[r.key]} onChange={(v) => setRatings((x) => ({ ...x, [r.key]: v }))} />
          ))}
        </>
      )}

      <h2 className="t-h3 mt-6">In your words</h2>
      <TextArea label={`What was the hardest or most annoying part of doing it ${w ? "with Wusool" : "this way"}?`} value={open.hardest} onChange={(v) => setOpen((x) => ({ ...x, hardest: v }))} />
      <TextArea
        label={w ? "Was there a moment you weren’t sure what Wusool had understood, or what to do next? What happened?" : "Was there a moment you weren’t sure your numbers were right? What did you do?"}
        value={open.unsure}
        onChange={(v) => setOpen((x) => ({ ...x, unsure: v }))}
      />
      {missing && <p className="t-caption mt-2 text-ink-2">Answer every scale to continue (the two text boxes are optional).</p>}
      {err && <p className="mt-3 text-pink-text">{err}</p>}
      <div className="mt-6">
        <Button full disabled={!ok} loading={busy} onClick={() => act({ action: "questions", pos: c.pos, data: { tlx, ratings, sus, ueq: w ? ueq : undefined, open } })}>
          {c.pos === 1 ? "Continue to part 2" : "Continue"}
        </Button>
      </div>
    </Frame>
  );
}

// ---------------------------------------------------------------------------
function Final({ set }: { set: (s: StudyState) => void }) {
  const { act, busy, err } = useAct(set);
  const [d, setD] = useState<Record<string, string>>({});
  const [contact, setContact] = useState("");
  const u = (k: string) => (v: string | string[]) => setD((x) => ({ ...x, [k]: String(v) }));
  return (
    <Frame step={6}>
      <h1 className="t-title">Last questions</h1>
      <Choice label="Next time you settle an outing, which would you rather use?" value={d.preference} onChange={u("preference")} options={[{ v: "wusool", l: "Wusool" }, { v: "manual", l: "My usual way" }, { v: "none", l: "No preference" }]} />
      <TextArea label="Why?" value={d.why ?? ""} onChange={u("why")} />
      <TextArea label="What would stop you from using Wusool with your friends?" value={d.barrier ?? ""} onChange={u("barrier")} />
      <TextArea label="If you could change one thing about Wusool, what would it be?" value={d.change ?? ""} onChange={u("change")} />
      <TextArea label="Anything else? (optional)" value={d.other ?? ""} onChange={u("other")} rows={2} />
      <div className="mt-4 rounded-[18px] bg-paper-warm p-4">
        <p className="t-body-s font-medium">Optional: would you do a 10-minute follow-up chat?</p>
        <p className="t-caption mt-1 text-ink-2">Leave an email or WhatsApp number. It’s stored separately from your answers and deleted after the project.</p>
        <input aria-label="Contact for follow-up (optional)" className="mt-2 h-11 w-full rounded-[12px] border-[1.5px] border-line-strong bg-paper px-3 text-[16px]" value={contact} onChange={(e) => setContact(e.target.value)} />
      </div>
      {err && <p className="mt-3 text-pink-text">{err}</p>}
      <div className="mt-6">
        <Button full disabled={!d.preference || !(d.why ?? "").trim()} loading={busy} onClick={() => act({ action: "final", data: d, contact })}>
          Finish
        </Button>
      </div>
    </Frame>
  );
}

function Thanks({ code }: { code: string }) {
  return (
    <Frame step={6}>
      <h1 className="t-title">Thank you! 💛</h1>
      <p className="t-body mt-3">You’re done. Everything in the study was made up and nothing was sent to anyone.</p>
      <p className="t-body mt-3">
        Your participant code is <b className="rounded bg-lime px-1.5">{code}</b>. Keep it if you want to ask us to delete your answers later.
      </p>
      <p className="t-body-s mt-3 text-ink-2">If you know other students who’d try it, please share the link. Don’t tell them about the receipts or the late message, so their first try is as fresh as yours was.</p>
      <Withdraw />
    </Frame>
  );
}

function Withdraw() {
  const [ask, setAsk] = useState(false);
  return (
    <div className="mt-10 text-center">
      {!ask ? (
        <button type="button" className="t-caption text-ink-2 underline" onClick={() => setAsk(true)}>
          Withdraw and delete my answers
        </button>
      ) : (
        <div className="t-caption space-x-3">
          <span>Delete everything you’ve entered?</span>
          <button
            type="button"
            className="font-semibold text-pink-text underline"
            onClick={async () => {
              await studyPost({ action: "withdraw" }).catch(() => {});
              window.location.href = "/study";
            }}
          >
            Yes, delete
          </button>
          <button type="button" className="underline" onClick={() => setAsk(false)}>
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
