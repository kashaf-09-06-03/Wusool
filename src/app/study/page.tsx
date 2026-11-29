"use client";
import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { Button, Notice } from "@/components/ui";
import { Choice, LateMessage, Likert, nameOf, ScenarioCard, setStudyLogPos, studyLog, studyPost, TextArea, TlxScale, TransferEditor, useVisibilityLog, type StudyCondition, type StudyState } from "@/components/study/kit";
import { ExplainForm } from "@/components/study/explain";
import { RATINGS_BOTH, RATINGS_WUSOOL, SUS, TLX, UEQS } from "@/components/study/instruments";
import { receiptText, SCENARIOS, type ScenarioId } from "@/lib/study";
import { Calculator } from "@/components/study/tools";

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
  const [screen, setScreen] = useState<"hello" | "check">("hello");
  const [adult, setAdult] = useState(false);
  const [agree, setAgree] = useState(false);
  const [more, setMore] = useState(false);
  const { act, busy, err } = useAct(set);
  const source = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("src") : null;

  if (screen === "hello")
    return (
      <Frame>
        <p className="t-label text-pink-text">Hey! 👋</p>
        <h1 className="t-title mt-1">Help us test a bill-splitting app</h1>
        <p className="t-body mt-3 text-ink-2">You’ll settle two pretend dinners with friends: once with our app, Wusool, and once by hand. Then you tell us what it was like.</p>
        {withdrawn && <Notice className="mt-4">Your earlier answers were deleted. You can start again if you like.</Notice>}
        <div className="mt-5 grid gap-2.5">
          {[
            ["⏱", "About 25–35 minutes", "In one go, with breaks between parts if you need. A phone or a laptop both work."],
            ["🧾", "It’s all pretend", "Made-up receipts and names. No money, nothing gets sent."],
            ["🙌", "No wrong answers", "We’re testing the app, not you. Getting stuck is useful for us."],
          ].map(([icon, title, sub]) => (
            <div key={title} className="flex items-start gap-3 rounded-[18px] bg-paper-warm p-3.5">
              <span className="text-[22px] leading-none">{icon}</span>
              <span>
                <span className="t-label block">{title}</span>
                <span className="t-body-s text-ink-2">{sub}</span>
              </span>
            </div>
          ))}
        </div>
        <p className="t-label mt-6">What you’ll do</p>
        <ol className="mt-2 space-y-1.5">
          {["A few quick questions about you", "Settle a dinner with Wusool", "Settle another one by hand, with a calculator and notes built in", "Short questions after each, then you’re done"].map((t, i) => (
            <li key={t} className="t-body-s flex items-center gap-2.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink text-[12px] font-semibold text-white">{i + 1}</span>
              {t}
            </li>
          ))}
        </ol>
        <p className="t-caption mt-2 text-ink-2">The two dinners may come in either order.</p>
        <div className="mt-7">
          <Button full onClick={() => (setScreen("check"), window.scrollTo({ top: 0 }))}>
            Sounds good
          </Button>
        </div>
        <p className="t-caption mt-4 text-center text-ink-2">An HCI course project by Rejaa Ahmed and Kashaf Saleem, IBA Karachi</p>
      </Frame>
    );

  return (
    <Frame>
      <button type="button" className="t-label text-blue" onClick={() => setScreen("hello")}>
        ← Back
      </button>
      <h1 className="t-title mt-2">Quick check before we start</h1>
      <ul className="t-body mt-4 space-y-3">
        <li>🔒 Your answers are saved under a code like P012, not your name.</li>
        <li>📊 While you use the app we note how long things take and which screens you tap.</li>
        <li>↩️ You can stop whenever you want, and delete your answers with one tap.</li>
      </ul>
      <button type="button" className="t-body-s mt-4 text-blue underline" onClick={() => setMore((v) => !v)} aria-expanded={more}>
        {more ? "Hide the details" : "More details"}
      </button>
      {more && (
        <ul className="t-body-s mt-2 space-y-1.5 rounded-[16px] bg-paper-warm p-4 text-ink-2">
          <li>Taking part is voluntary. There’s a “Withdraw and delete my answers” link at the bottom of every page.</li>
          <li>We record your questionnaire answers, the amounts you enter, the story you tell the app, timings, screen views and time spent in other apps (for example a calculator).</li>
          <li>No real names, phone numbers or bank details are needed or used. If you leave a contact for a follow-up chat, it’s stored separately and deleted after the project.</li>
          <li>Results are used only for our course project and its report. Quotes appear without names.</li>
        </ul>
      )}
      <div className="mt-6 space-y-3 rounded-[18px] p-1">
        <label className="t-body flex items-start gap-3">
          <input type="checkbox" className="mt-1 h-5 w-5" checked={adult} onChange={(e) => setAdult(e.target.checked)} /> I am 18 or older.
        </label>
        <label className="t-body flex items-start gap-3">
          <input type="checkbox" className="mt-1 h-5 w-5" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> I’m happy to take part.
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
          Let’s start
        </Button>
      </div>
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
      <p className="t-body-s mt-2 text-ink-2">Eight quick questions.</p>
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
              <li>Make an outing. To add your 5 friends, use <b>Add all 5</b> in the <b>Study</b> tab on the right edge of the screen.</li>
              <li>Add the 2 receipts and the ride screenshot. The Study tab has an <b>Attach</b> button for each, so you don’t need to save images. Add the parking too.</li>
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

/** Notes and calculator history survive reloads (per browser, per part). */
function useStored<T>(key: string, init: () => T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => {
    try {
      const raw = sessionStorage.getItem(key);
      if (raw) return JSON.parse(raw) as T;
    } catch {}
    return init();
  });
  const set = (x: T) => {
    setV(x);
    try {
      sessionStorage.setItem(key, JSON.stringify(x));
    } catch {}
  };
  return [v, set];
}

type ToolTab = "scenario" | "calc" | "notes" | "answer";

function ByHandTools({ c, tab, setTab, answerSlot }: { c: StudyCondition; tab: ToolTab; setTab: (t: ToolTab) => void; answerSlot: React.ReactNode }) {
  const [notes, setNotes] = useStored(`wusool-notes-${c.pos}`, () => receiptText(c.scen));
  const [tape, setTape] = useStored<{ expr: string; result: number }[]>(`wusool-tape-${c.pos}`, () => []);
  const tabs: [ToolTab, string][] = [
    ["scenario", "Scenario"],
    ["calc", "Calculator"],
    ["notes", "Notes"],
    ["answer", "Answer"],
  ];
  return (
    <>
      <div className="sticky top-0 z-20 -mx-5 mt-4 bg-paper/95 px-5 py-2 backdrop-blur sm:-mx-8 sm:px-8">
        <div className="grid grid-cols-4 gap-1 rounded-full bg-paper-warm p-1" role="tablist" aria-label="Tools">
          {tabs.map(([k, l]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => (setTab(k), studyLog("tab", { tab: k }))}
              className={clsx("h-9 rounded-full text-[13.5px] font-semibold", tab === k ? "bg-ink text-white" : "text-ink-2")}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-3">
        <div hidden={tab !== "scenario"}>
          <ScenarioCard scen={c.scen} />
        </div>
        <div hidden={tab !== "calc"}>
          <Calculator tape={tape} setTape={setTape} />
        </div>
        <div hidden={tab !== "notes"}>
          <p className="t-caption text-ink-2">The receipts are typed out for you. Add your working anywhere.</p>
          <textarea
            aria-label="Notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            spellCheck={false}
            className="mt-2 h-[60dvh] w-full rounded-[14px] border-[1.5px] border-line-strong bg-paper p-3 font-mono text-[14px] leading-6 outline-none focus:border-blue"
          />
        </div>
        <div hidden={tab !== "answer"}>{answerSlot}</div>
      </div>
    </>
  );
}

const notesOf = (pos: number) => {
  try {
    return JSON.parse(sessionStorage.getItem(`wusool-notes-${pos}`) ?? '""') as string;
  } catch {
    return "";
  }
};

function Manual({ c, set, step }: { c: StudyCondition; set: (s: StudyState) => void; step: number }) {
  const { act, busy, err } = useAct(set);
  const [rows, setRows] = useState<Row[]>(() => toRows(c.answer?.transfers));
  const [tab, setTab] = useState<ToolTab>(c.hasFirstAnswer ? "answer" : "scenario");
  const s = SCENARIOS[c.scen];
  const valid = rows.filter((r) => r.from && r.to && r.from !== r.to && Number(r.amount) > 0);
  const incomplete = rows.some((r) => (r.from || r.to || r.amount) && !(r.from && r.to && r.from !== r.to && Number(r.amount) > 0));

  if (c.stage === "explain") return <Explain c={c} set={set} step={step} />;

  const answer = (
    <>
      {c.hasFirstAnswer && (
        <div className="mb-5 space-y-2">
          <p className="t-label">New message</p>
          <LateMessage scen={c.scen} />
          <p className="t-body-s text-ink-2">Update your payments so they’re right, then submit again.</p>
        </div>
      )}
      <h2 className="t-h3">Who pays whom</h2>
      <p className="t-body-s mt-1 text-ink-2">One row per payment, in whole rupees. Everything that settles the outing.</p>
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
          onClick={() => act({ action: "manual", pos: c.pos, final: c.hasFirstAnswer, note: notesOf(c.pos), transfers: valid.map((r) => ({ from: r.from, to: r.to, amount: Number(r.amount) })) })}
        >
          {c.hasFirstAnswer ? "Submit updated payments" : "Submit payments"}
        </Button>
      </div>
    </>
  );

  return (
    <Frame step={step}>
      <p className="t-label text-pink-text">Part {c.pos} of 2 · by hand</p>
      <h1 className="t-title mt-1">Settle {s.title} by hand</h1>
      {c.stage === "intro" ? (
        <>
          <p className="t-body mt-3">Imagine this outing just happened and you ({nameOf(c.scen, s.you)}) are settling it for the group, the way people usually do: working it out yourself with a calculator and notes.</p>
          <ul className="t-body-s mt-3 space-y-1.5 rounded-[18px] bg-paper-warm p-4">
            <li>🧮 A <b>calculator</b> and a <b>notes</b> pad are built into this page. The receipts are already typed into the notes.</li>
            <li>✍️ When you’re done, enter <b>who pays whom</b> under <b>Answer</b>.</li>
            <li>🙏 Please stay on this page: no other apps, splitting apps or AI.</li>
          </ul>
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
        <ByHandTools c={c} tab={tab} setTab={setTab} answerSlot={answer} />
      )}
      <Withdraw />
    </Frame>
  );
}

function Explain({ c, set, step }: { c: StudyCondition; set: (s: StudyState) => void; step: number }) {
  const { act, busy, err } = useAct(set);
  const [tab, setTab] = useState<ToolTab>("answer");
  return (
    <Frame step={step}>
      <p className="t-label text-pink-text">Part {c.pos} of 2 · by hand</p>
      <h1 className="t-title mt-1">One friend has a question</h1>
      <p className="t-body-s mt-2 text-ink-2">Answer from your own working. Your notes and calculator are still here.</p>
      <ByHandTools c={c} tab={tab} setTab={setTab} answerSlot={<ExplainForm scen={c.scen} busy={busy} err={err} onSubmit={(v) => act({ action: "explain", pos: c.pos, ...v })} />} />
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
  const susItems = useMemo(() => SUS(w ? "Wusool" : "working it out by hand"), [w]);
  const ratingKeys = [...RATINGS_BOTH.map((r) => r.key), "seq", ...(w ? RATINGS_WUSOOL.map((r) => r.key) : [])];
  const ok = TLX.every((t) => tlx[t.key] !== undefined) && ratingKeys.every((k) => ratings[k]) && sus.every(Boolean) && (!w || ueq.every(Boolean));
  const missing = !ok;
  return (
    <Frame step={step}>
      <p className={clsx("t-label", w ? "text-blue" : "text-pink-text")}>Part {c.pos} of 2 · {w ? "Wusool" : "by hand"} · questions</p>
      <h1 className="t-title mt-1">How was that?</h1>
      <p className="t-body-s mt-2 text-ink-2">About the task you just did {w ? "with Wusool" : "by hand"}. Go with your first reaction.</p>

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

      <h2 className="t-h3 mt-6">{w ? "Wusool" : "Working it out by hand"}</h2>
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
      <Choice label="Next time you settle an outing, which would you rather use?" value={d.preference} onChange={u("preference")} options={[{ v: "wusool", l: "Wusool" }, { v: "manual", l: "By hand" }, { v: "none", l: "No preference" }]} />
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
