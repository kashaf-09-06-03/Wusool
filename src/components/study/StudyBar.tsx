"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import useSWR, { mutate as globalMutate } from "swr";
import clsx from "clsx";
import { Check, Paperclip, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui";
import { SCENARIOS } from "@/lib/study";
import { LateMessage, ScenarioCard, setStudyLogPos, studyLog, studyPost, useVisibilityLog, type StudyState } from "./kit";
import { ExplainForm } from "./explain";

const hasFlag = () => typeof document !== "undefined" && document.cookie.split("; ").some((c) => c === "wusool_study_on=1");
const fetchState = (u: string) => fetch(u, { credentials: "same-origin", cache: "no-store" }).then((r) => r.json() as Promise<StudyState>);

/** Records every app API call (method, path, status, duration) while a Wusool task is running. */
function useFetchLogger(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const orig = window.fetch;
    const wrapped: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const path = url.startsWith("http") ? new URL(url).pathname : url.split("?")[0];
      const m = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
      const t0 = performance.now();
      try {
        const res = await orig(input, init);
        if (path.startsWith("/api/") && !path.startsWith("/api/study")) studyLog("api", { m, u: path, s: res.status, ms: Math.round(performance.now() - t0) });
        return res;
      } catch (e) {
        if (path.startsWith("/api/") && !path.startsWith("/api/study")) studyLog("api", { m, u: path, s: 0, ms: Math.round(performance.now() - t0) });
        throw e;
      }
    };
    window.fetch = wrapped;
    return () => {
      if (window.fetch === wrapped) window.fetch = orig;
    };
  }, [active]);
}

export function StudyBar() {
  const pathname = usePathname();
  const router = useRouter();
  const [flag, setFlag] = useState(false);
  useEffect(() => setFlag(hasFlag()), [pathname]);
  const inStudyPage = pathname.startsWith("/study");
  const { data, mutate } = useSWR<StudyState>(flag && !inStudyPage ? "/api/study" : null, fetchState, { refreshInterval: 8000, revalidateOnFocus: true });
  const cur = data?.current;
  const active = Boolean(flag && !inStudyPage && cur && cur.cond === "wusool" && ["task", "explain", "t6", "questions"].includes(cur.stage));
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [attached, setAttached] = useState<Record<string, "busy" | "done" | "error">>({});
  const [friends, setFriends] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [t6, setT6] = useState<{ requested: boolean; maaf: boolean } | null>(null);
  const shownRef = useRef(false);
  const cond = data?.conditions?.find((c) => c.pos === cur?.pos);

  useFetchLogger(active && cur?.stage !== "questions");
  useVisibilityLog(active);
  useEffect(() => {
    if (active && cur) setStudyLogPos(cur.pos);
  }, [active, cur]);
  useEffect(() => {
    if (active) studyLog("page", { p: pathname });
  }, [active, pathname]);

  // The late message arrives the first time the participant reaches "What Wusool understood".
  const outingId = pathname.match(/^\/o\/(o_[^/]+)/)?.[1] ?? null;
  useEffect(() => {
    if (!active || !cur || cur.stage !== "task" || !cond || cond.correctionShownAt || shownRef.current) return;
    if (!/^\/o\/[^/]+\/review/.test(pathname)) return;
    shownRef.current = true;
    const t = setTimeout(async () => {
      try {
        const s = await studyPost({ action: "first_result", pos: cur.pos, outingId });
        mutate(s, { revalidate: false });
        setMsg(true);
      } catch {
        shownRef.current = false;
      }
    }, 2500);
    return () => clearTimeout(t);
  }, [active, cur, cond, pathname, outingId, mutate]);

  const act = useCallback(
    async (body: Record<string, unknown>) => {
      setBusy(true);
      setErr(null);
      try {
        const s = await studyPost(body);
        mutate(s, { revalidate: false });
        return s;
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Something went wrong.");
        return null;
      } finally {
        setBusy(false);
      }
    },
    [mutate],
  );

  if (!active || !cur || !cond) return null;
  const s = SCENARIOS[cur.scen];

  const attach = async (file: string, label: string) => {
    if (!outingId) return;
    setAttached((x) => ({ ...x, [file]: "busy" }));
    try {
      const blob = await (await fetch(`/study/${file}`)).blob();
      const form = new FormData();
      form.append("file", new File([blob], file, { type: blob.type }));
      form.append("kind", /ride|careem/i.test(label) ? "ride" : "receipt");
      const res = await fetch(`/api/outings/${outingId}/evidence`, { method: "POST", body: form, credentials: "same-origin" });
      const json = await res.json();
      if (!res.ok || !json.results?.[0]?.ok) throw new Error();
      setAttached((x) => ({ ...x, [file]: "done" }));
      studyLog("attach", { file });
      await globalMutate(() => true);
      router.refresh();
    } catch {
      setAttached((x) => ({ ...x, [file]: "error" }));
    }
  };

  const addFriends = async () => {
    if (!outingId) return;
    setFriends("busy");
    try {
      const view = await (await fetch(`/api/outings/${outingId}`, { credentials: "same-origin" })).json();
      const have = new Set<string>((view.members ?? []).map((m: { name: string }) => m.name.trim().split(/\s+/)[0].toLowerCase()));
      for (const m of s.members) {
        if (m.id === s.you || have.has(m.name.toLowerCase())) continue;
        await fetch(`/api/outings/${outingId}/members`, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: m.name, force: true }) });
      }
      setFriends("done");
      studyLog("add_friends");
      await globalMutate(() => true);
      router.refresh();
    } catch {
      setFriends("error");
    }
  };

  const tab = (
    <button
      type="button"
      onClick={() => (setOpen(true), studyLog("card_open"))}
      className={clsx("fixed right-0 top-[38%] z-[70] flex flex-col items-center gap-1 rounded-l-[14px] bg-ink px-1.5 py-3 text-white shadow-lg", msg && "animate-pulse")}
      aria-label="Open the study panel"
    >
      <span className="text-[11px] font-semibold tracking-[0.12em] [writing-mode:vertical-rl]">STUDY</span>
      {cur.stage !== "task" && <span className="h-2 w-2 rounded-full bg-lime" />}
    </button>
  );

  return (
    <>
      {tab}
      {msg && !open && (
        <div role="alertdialog" aria-label="New message" className="fixed inset-x-3 top-3 z-[80] mx-auto max-w-[440px] rounded-[20px] bg-white p-3 shadow-[0_18px_50px_rgba(0,0,0,0.25)]">
          <LateMessage scen={cur.scen} />
          <div className="mt-2 flex justify-end">
            <Button size="S" onClick={() => (setMsg(false), studyLog("correction_ack"))}>
              Got it
            </Button>
          </div>
        </div>
      )}
      {open && (
        <div className="fixed inset-0 z-[75] flex justify-end bg-ink/40" onClick={() => (setOpen(false), studyLog("card_close"))}>
          <aside className="h-full w-full max-w-[440px] overflow-y-auto bg-paper p-4 shadow-2xl" onClick={(e) => e.stopPropagation()} aria-label="Study panel">
            <div className="flex items-center justify-between">
              <p className="t-label text-blue">Part {cur.pos} of 2 · Wusool</p>
              <button type="button" aria-label="Close the study panel" className="rounded-full p-2" onClick={() => (setOpen(false), studyLog("card_close"))}>
                <X size={20} />
              </button>
            </div>

            {cur.stage === "task" && (
              <>
                <h2 className="t-h3 mt-1">Settle {s.title} in Wusool</h2>
                {cond.correctionShownAt && (
                  <div className="mt-3">
                    <LateMessage scen={cur.scen} />
                  </div>
                )}
                <div className="mt-4 rounded-[18px] bg-blue-tint p-3">
                  <p className="t-label text-[14px]">Add your friends</p>
                  {outingId ? (
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="t-body-s">{s.members.filter((m) => m.id !== s.you).map((m) => m.name).join(", ")}</span>
                      <Button size="S" variant={friends === "done" ? "outline" : "primary"} loading={friends === "busy"} disabled={friends === "done"} icon={friends === "done" ? <Check size={14} /> : <UserPlus size={14} />} onClick={addFriends}>
                        {friends === "done" ? "Added" : friends === "error" ? "Retry" : "Add all 5"}
                      </Button>
                    </div>
                  ) : (
                    <p className="t-caption mt-1 text-ink-2">Create the outing first (Home → Add Outing), then come back here.</p>
                  )}
                  <p className="t-caption mt-2 text-ink-2">In real life they’d join from your invite link. You can also add them yourself with “Add manually”.</p>
                </div>
                <div className="mt-3 rounded-[18px] bg-blue-tint p-3">
                  <p className="t-label text-[14px]">Attach the receipts</p>
                  {outingId ? (
                    <ul className="mt-2 space-y-1.5">
                      {s.images.map((im) => (
                        <li key={im.file} className="flex items-center justify-between gap-2">
                          <span className="t-body-s">{im.label}</span>
                          <Button size="S" variant={attached[im.file] === "done" ? "outline" : "primary"} loading={attached[im.file] === "busy"} disabled={attached[im.file] === "done"} icon={attached[im.file] === "done" ? <Check size={14} /> : <Paperclip size={14} />} onClick={() => attach(im.file, im.label)}>
                            {attached[im.file] === "done" ? "Attached" : attached[im.file] === "error" ? "Retry" : "Attach"}
                          </Button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="t-caption mt-1 text-ink-2">Open your outing first (create it from Home), then come back here to attach.</p>
                  )}
                  <p className="t-caption mt-2 text-ink-2">This puts the image into your outing, as if you’d picked it from your gallery.</p>
                </div>
                <div className="mt-4">
                  <ScenarioCard scen={cur.scen} compact />
                </div>
                {err && <p className="mt-3 text-pink-text">{err}</p>}
                <div className="mt-5 space-y-2">
                  <Button full disabled={!cur.published} loading={busy} onClick={() => act({ action: "finish", pos: cur.pos })}>
                    I’ve published · I’m done
                  </Button>
                  {!cur.published && <p className="t-caption text-center text-ink-2">This unlocks once you’ve published the outing.</p>}
                  <button
                    type="button"
                    className="t-caption block w-full py-2 text-center text-ink-2 underline"
                    onClick={() => {
                      if (window.confirm("Skip the rest of this part? That’s fine. It tells us where Wusool got in the way.")) act({ action: "finish", pos: cur.pos, gaveUp: true });
                    }}
                  >
                    I’m stuck, skip this part
                  </button>
                </div>
              </>
            )}

            {cur.stage === "explain" && (
              <>
                <h2 className="t-h3 mt-1">One friend has a question</h2>
                <p className="t-body-s mt-1 text-ink-2">You can close this panel and look around Wusool to answer.</p>
                <div className="mt-3">
                  <ExplainForm scen={cur.scen} busy={busy} err={err} onSubmit={(v) => act({ action: "explain", pos: cur.pos, ...v })} />
                </div>
              </>
            )}

            {cur.stage === "t6" && (
              <>
                <h2 className="t-h3 mt-1">Last thing in the app</h2>
                <p className="t-body mt-2">
                  From <b>Balances</b>, send <b>{cur.scen === "A" ? "Bilal" : "Omar"}</b> a <b>Wusool</b> request (ask him to pay), then forgive <b>{cur.scen === "A" ? "Mariam" : "Hira"}</b>’s balance with <b>Maaf</b>.
                </p>
                <ul className="t-body-s mt-3 space-y-1">
                  <li>{t6?.requested ? "✅" : "⬜"} Wusool request to {cur.scen === "A" ? "Bilal" : "Omar"}</li>
                  <li>{t6?.maaf ? "✅" : "⬜"} Maaf for {cur.scen === "A" ? "Mariam" : "Hira"}</li>
                </ul>
                {err && <p className="mt-3 text-pink-text">{err}</p>}
                <div className="mt-4 space-y-2">
                  <Button
                    full
                    loading={busy}
                    onClick={async () => {
                      const st = await studyPost<{ requested: boolean; maaf: boolean }>({ action: "t6_check", pos: cur.pos }).catch(() => null);
                      if (st) setT6(st);
                      if (st?.requested && st.maaf) act({ action: "t6", pos: cur.pos, skipped: false });
                      else setErr("Not both done yet. Close this panel and try in Balances.");
                    }}
                  >
                    I’ve done both
                  </Button>
                  <button type="button" className="t-caption block w-full py-2 text-center text-ink-2 underline" onClick={() => act({ action: "t6", pos: cur.pos, skipped: true })}>
                    I can’t find how, skip
                  </button>
                </div>
              </>
            )}

            {cur.stage === "questions" && (
              <>
                <h2 className="t-h3 mt-1">Done in the app 🎉</h2>
                <p className="t-body mt-2">A few questions about using Wusool, then the other part.</p>
                <div className="mt-4">
                  <Button full onClick={() => router.push("/study")}>
                    Continue to the questions
                  </Button>
                </div>
              </>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
