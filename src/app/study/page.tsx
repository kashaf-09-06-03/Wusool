"use client";
import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { Button, Notice } from "@/components/ui";
import { Choice, Likert, setStudyLogPos, studyPost, TextArea, TlxScale, useVisibilityLog, type StudyCondition, type StudyState } from "@/components/study/kit";
import { RATINGS_BOTH, RATINGS_WUSOOL, SUS, TLX, UEQS } from "@/components/study/instruments";

const fetchState = (u: string) => fetch(u, { credentials: "same-origin", cache: "no-store" }).then((r) => r.json() as Promise<StudyState>);

function Frame({ children, step, total = 4 }: { children: React.ReactNode; step?: number; total?: number }) {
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
        <p className="t-body mt-3 text-ink-2">You’ll try our bill-splitting app, Wusool, look around, and split one small pretend bill in it. Then you tell us what it was like.</p>
        {withdrawn && <Notice className="mt-4">Your earlier answers were deleted. You can start again if you like.</Notice>}
        <div className="mt-5 grid gap-2.5">
          {[
            ["📱", "Phone or laptop", "Go at your own pace."],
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
          {["A few quick questions about you", "Quick tips, then look around Wusool", "One small task: split a lunch bill in the app", "Short questions, then you’re done"].map((t, i) => (
            <li key={t} className="t-body-s flex items-center gap-2.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink text-[12px] font-semibold text-white">{i + 1}</span>
              {t}
            </li>
          ))}
        </ol>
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
          <li>No real names, phone numbers or bank details are needed or used.</li>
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
  const step = 2;
  useEffect(() => setStudyLogPos(c.pos), [c.pos]);
  useVisibilityLog(c.stage === "task" || c.stage === "explain");
  if (c.stage === "questions") return <Questions c={c} set={set} step={step + 1} />;
  return <WusoolIntro c={c} set={set} step={step} />;
}

const TIPS = [
  { emoji: "➕", title: "Make an outing", body: "Tap Add Outing after a get-together. Friends join from your invite link. In this study, the Study tab on the right edge adds them for you." },
  { emoji: "🧾", title: "Add the receipts", body: "Snap or pick photos of receipts and ride screenshots. Wusool reads the items and totals." },
  { emoji: "🗣️", title: "Tell it what happened", body: "Type or say who paid and who had what, in your own words. English, Urdu or both." },
  { emoji: "✅", title: "Check, then publish", body: "See what Wusool understood, fix anything with a quick message, and publish. Everyone sees what they owe, and you can send a Wusool request or forgive with Maaf." },
];

function WusoolIntro({ c, set, step }: { c: StudyCondition; set: (s: StudyState) => void; step: number }) {
  const router = useRouter();
  const { act, busy, err } = useAct(set);
  const [tip, setTip] = useState(0);
  const go = async () => {
    const s = c.stage === "intro" ? await act({ action: "begin", pos: c.pos }) : true;
    if (s) router.push("/");
  };
  if (c.stage !== "intro")
    return (
      <Frame step={step}>
        <p className="t-label text-blue">Wusool</p>
        <h1 className="t-title mt-1">You’re in the middle of trying Wusool</h1>
        <p className="t-body mt-3">Go back to the app to carry on. The Study tab on the right edge of the screen has your next step.</p>
        <div className="mt-6">
          <Button full onClick={() => router.push("/")}>
            Back to Wusool
          </Button>
        </div>
        <Withdraw />
      </Frame>
    );
  const t = TIPS[tip];
  const last = tip === TIPS.length - 1;
  return (
    <Frame step={step}>
      <p className="t-label text-blue">Wusool</p>
      <h1 className="t-title mt-1">Quick tips</h1>
      <div className="mt-5 rounded-[24px] bg-blue-tint p-6" aria-live="polite">
        <p className="text-[40px] leading-none">{t.emoji}</p>
        <p className="t-h3 mt-3">{t.title}</p>
        <p className="t-body mt-2">{t.body}</p>
      </div>
      <div className="mt-3 flex items-center justify-center gap-1.5" aria-label={`Tip ${tip + 1} of ${TIPS.length}`}>
        {TIPS.map((_, i) => (
          <button key={i} type="button" aria-label={`Tip ${i + 1}`} onClick={() => setTip(i)} className={clsx("h-2 rounded-full transition-all", i === tip ? "w-6 bg-ink" : "w-2 bg-line-strong")} />
        ))}
      </div>
      <div className="mt-5 flex gap-2">
        {tip > 0 && (
          <Button variant="outline" onClick={() => setTip(tip - 1)}>
            Back
          </Button>
        )}
        {!last ? (
          <Button full onClick={() => setTip(tip + 1)}>
            Next tip
          </Button>
        ) : (
          <Button full loading={busy} onClick={go}>
            Open Wusool
          </Button>
        )}
      </div>
      {!last && (
        <button type="button" className="t-caption mt-3 block w-full text-center text-ink-2 underline" onClick={() => setTip(TIPS.length - 1)}>
          Skip tips
        </button>
      )}
      <p className="t-body-s mt-6 text-ink-2">First, look around the app as much as you like (there’s a sample outing to play with). When you’re ready, tap <b>Start the task</b> in the Study tab for one small task.</p>
      {err && <p className="mt-3 text-pink-text">{err}</p>}
      <Withdraw />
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
      <p className="t-label text-blue">Wusool · questions</p>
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
          Continue
        </Button>
      </div>
    </Frame>
  );
}

// ---------------------------------------------------------------------------
function Final({ set }: { set: (s: StudyState) => void }) {
  const { act, busy, err } = useAct(set);
  const [d, setD] = useState<Record<string, string>>({});
  const u = (k: string) => (v: string | string[]) => setD((x) => ({ ...x, [k]: String(v) }));
  return (
    <Frame step={4}>
      <h1 className="t-title">Last questions</h1>
      <Choice label="Next time you settle an outing, would you rather use Wusool or your usual way?" value={d.preference} onChange={u("preference")} options={[{ v: "wusool", l: "Wusool" }, { v: "usual", l: "My usual way" }, { v: "none", l: "Not sure" }]} />
      <TextArea label="Why?" value={d.why ?? ""} onChange={u("why")} />
      <TextArea label="What would stop you from using Wusool with your friends?" value={d.barrier ?? ""} onChange={u("barrier")} />
      <TextArea label="If you could change one thing about Wusool, what would it be?" value={d.change ?? ""} onChange={u("change")} />
      <TextArea label="Anything else? (optional)" value={d.other ?? ""} onChange={u("other")} rows={2} />
      {err && <p className="mt-3 text-pink-text">{err}</p>}
      <div className="mt-6">
        <Button full disabled={!d.preference || !(d.why ?? "").trim()} loading={busy} onClick={() => act({ action: "final", data: d })}>
          Finish
        </Button>
      </div>
    </Frame>
  );
}

function Thanks({ code }: { code: string }) {
  return (
    <Frame step={4}>
      <h1 className="t-title">Thank you! 💛</h1>
      <p className="t-body mt-3">You’re done. Everything in the study was made up and nothing was sent to anyone.</p>
      <p className="t-body mt-3">
        Your participant code is <b className="rounded bg-lime px-1.5">{code}</b>. Keep it if you want to ask us to delete your answers later.
      </p>
      <p className="t-body-s mt-3 text-ink-2">If you know other students who’d try it, please share the link. Don’t tell them about the task, so their first try is as fresh as yours was.</p>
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
