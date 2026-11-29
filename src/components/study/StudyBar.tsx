"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import useSWR from "swr";
import clsx from "clsx";
import { X } from "lucide-react";
import { Button } from "@/components/ui";
import { SCENARIOS } from "@/lib/study";
import {
  ScenarioCard,
  setStudyLogPos,
  studyLog,
  studyPost,
  useVisibilityLog,
  type StudyState,
} from "./kit";

const hasFlag = () =>
  typeof document !== "undefined" &&
  document.cookie.split("; ").some((c) => c === "wusool_study_on=1");
const fetchState = (u: string) =>
  fetch(u, { credentials: "same-origin", cache: "no-store" }).then(
    (r) => r.json() as Promise<StudyState>,
  );

/** Records every app API call (method, path, status, duration) while the Wusool part is running. */
function useFetchLogger(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const orig = window.fetch;
    const wrapped: typeof fetch = async (input, init) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.href
            : input.url;
      const path = url.startsWith("http")
        ? new URL(url).pathname
        : url.split("?")[0];
      const m = (
        init?.method ?? (input instanceof Request ? input.method : "GET")
      ).toUpperCase();
      const t0 = performance.now();
      const log = (s: number) =>
        path.startsWith("/api/") &&
        !path.startsWith("/api/study") &&
        studyLog("api", {
          m,
          u: path,
          s,
          ms: Math.round(performance.now() - t0),
        });
      try {
        const res = await orig(input, init);
        log(res.status);
        return res;
      } catch (e) {
        log(0);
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
  const { data, mutate } = useSWR<StudyState>(
    flag && !inStudyPage ? "/api/study" : null,
    fetchState,
    {
      // Check often during the task, so publishing moves straight on.
      refreshInterval: (d) => (d?.current?.stage === "task" ? 2500 : 8000),
      revalidateOnFocus: true,
    },
  );
  const cur = data?.current;
  const active = Boolean(
    flag &&
    !inStudyPage &&
    cur &&
    cur.cond === "wusool" &&
    ["explore", "task", "questions"].includes(cur.stage),
  );
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const markedRef = useRef(false);
  const finishingRef = useRef(false);
  const cond = data?.conditions?.find((c) => c.pos === cur?.pos);

  useFetchLogger(active && cur?.stage !== "questions");
  useVisibilityLog(active);
  useEffect(() => {
    if (active && cur) setStudyLogPos(cur.pos);
  }, [active, cur]);
  useEffect(() => {
    if (active) studyLog("page", { p: pathname });
  }, [active, pathname]);
  // Home hides the sample outing during the task, so it can't be settled by mistake.
  useEffect(() => {
    if (!flag) return;
    document.cookie = `wusool_study_task=${active && cur?.stage === "task" ? 1 : 0}; path=/; samesite=lax`;
  }, [flag, active, cur?.stage]);
  // Open the panel on the first app screen, so the next step is obvious.
  useEffect(() => {
    if (
      active &&
      cur?.stage === "explore" &&
      !sessionStorage.getItem("wusool-study-seen")
    ) {
      sessionStorage.setItem("wusool-study-seen", "1");
      setOpen(true);
    }
  }, [active, cur?.stage]);

  // Time to first result: the first time the participant reaches "What Wusool understood" during the task.
  const outingId = pathname.match(/^\/o\/(o_[^/]+)/)?.[1] ?? null;
  useEffect(() => {
    if (
      !active ||
      cur?.stage !== "task" ||
      !cond ||
      cond.firstResultAt ||
      markedRef.current
    )
      return;
    if (!/^\/o\/[^/]+\/review/.test(pathname)) return;
    markedRef.current = true;
    studyPost({ action: "first_result", pos: cur.pos, outingId })
      .then((s) => mutate(s, { revalidate: false }))
      .catch(() => (markedRef.current = false));
  }, [active, cur, cond, pathname, outingId, mutate]);

  // Re-check right away whenever the page changes during the task (publishing lands on the outing page).
  useEffect(() => {
    if (active && cur?.stage === "task") void mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Publishing ends the task: stop the clock and go to the questionnaire, no extra taps.
  useEffect(() => {
    if (!active || cur?.stage !== "task" || !cur.published || finishingRef.current) return;
    finishingRef.current = true;
    studyPost({ action: "finish", pos: cur.pos })
      .then((s) => mutate(s, { revalidate: false }))
      .catch(() => (finishingRef.current = false));
  }, [active, cur, mutate]);

  // Straight to the questionnaire (also if they wander back into the app before answering it).
  useEffect(() => {
    if (active && cur?.stage === "questions") router.push("/study");
  }, [active, cur?.stage, router]);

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

  const sheet = cur.stage === "task";
  const close = () => (setOpen(false), studyLog("card_close"));
  const stepRow = (
    n: number,
    text: React.ReactNode,
    action?: React.ReactNode,
  ) => (
    <li className="flex items-center justify-between gap-2 py-1.5">
      <span className="t-body-s flex items-start gap-2">
        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ink text-[11px] font-semibold text-white">
          {n}
        </span>
        <span>{text}</span>
      </span>
      {action}
    </li>
  );

  return (
    <>
      <button
        type="button"
        onClick={() => (setOpen(true), studyLog("card_open"))}
        className="fixed right-0 top-[38%] z-[70] flex flex-col items-center gap-1 rounded-l-[14px] bg-ink px-1.5 py-3 text-white shadow-lg"
        aria-label="Open the study panel"
      >
        <span className="text-[11px] font-semibold tracking-[0.12em] [writing-mode:vertical-rl]">
          STUDY
        </span>
        {cur.stage !== "task" && (
          <span className="h-2 w-2 rounded-full bg-lime" />
        )}
      </button>
      {open && (
        // During the task the panel is a half-height sheet with no backdrop, so the task stays readable while
        // typing the story above it. Other stages use the full side panel.
        <div
          className={
            sheet
              ? "pointer-events-none fixed inset-x-0 bottom-0 z-[75] flex justify-center"
              : "fixed inset-0 z-[75] flex justify-end bg-ink/40"
          }
          onClick={sheet ? undefined : close}
        >
          <aside
            className={
              sheet
                ? "pointer-events-auto max-h-[46dvh] w-full max-w-[560px] overflow-y-auto rounded-t-[24px] bg-paper p-4 shadow-[0_-12px_40px_rgba(0,0,0,0.18)] ring-1 ring-line"
                : "h-full w-full max-w-[440px] overflow-y-auto bg-paper p-4 shadow-2xl"
            }
            onClick={(e) => e.stopPropagation()}
            aria-label="Study panel"
          >
            <div className="flex items-center justify-between">
              <p className="t-label text-blue">Wusool study</p>
              <button
                type="button"
                aria-label="Close the study panel"
                className="rounded-full p-2"
                onClick={close}
              >
                <X size={20} />
              </button>
            </div>

            {cur.stage === "explore" && (
              <>
                <h2 className="t-h3 mt-1">Look around first</h2>
                <p className="t-body mt-2">
                  Explore Wusool as much as you like. Some ideas:
                </p>
                <ul className="t-body-s mt-2 space-y-1.5">
                  <li>
                    • On Home, tap <b>Load the sample outing</b> and open it.
                  </li>
                  <li>• See what Wusool understood, and who pays whom.</li>
                  <li>
                    • Try <b>See your debts</b>, a Wusool request, or Maaf.
                  </li>
                </ul>
                <p className="t-body-s mt-3 text-ink-2">
                  Nothing here is timed. When you’re ready, start the task. It’s
                  one small lunch bill.
                </p>
                {err && <p className="mt-3 text-pink-text">{err}</p>}
                <div className="mt-5">
                  <Button
                    full
                    loading={busy}
                    onClick={async () => {
                      const r = await act({
                        action: "start_task",
                        pos: cur.pos,
                      });
                      if (r?.current?.outingId)
                        router.push(`/o/${r.current.outingId}/narrate`);
                    }}
                  >
                    Start the task
                  </Button>
                </div>
              </>
            )}

            {cur.stage === "task" && (
              <>
                <h2 className="t-h3 mt-1">
                  Your task: split this lunch in Wusool
                </h2>
                <div className="mt-3">
                  <ScenarioCard scen={cur.scen} compact noImage />
                </div>
                <p className="t-body-s mt-3 text-ink-2">
                  Your outing is ready:{" "}
                  {s.members
                    .filter((m) => m.id !== s.you)
                    .map((m) => m.name)
                    .join(" and ")}{" "}
                  are in it and the receipt is added.
                </p>
                <ol className="mt-2 rounded-[18px] bg-blue-tint p-3">
                  {stepRow(
                    1,
                    <>
                      Tell Wusool who had what, in your own words (type or
                      speak)
                    </>,
                    cur.outingId && !pathname.endsWith("/narrate") ? (
                      <Button
                        size="S"
                        onClick={() =>
                          router.push(`/o/${cur.outingId}/narrate`)
                        }
                      >
                        Go
                      </Button>
                    ) : undefined,
                  )}
                  {stepRow(
                    2,
                    <>Check what Wusool understood; fix anything that’s off</>,
                  )}
                  {stepRow(3, <>Publish</>)}
                </ol>
                {err && <p className="mt-3 text-pink-text">{err}</p>}
                <div className="mt-5 space-y-2">
                  <Button
                    full
                    disabled={!cur.published}
                    loading={busy}
                    onClick={() => act({ action: "finish", pos: cur.pos })}
                  >
                    I’ve published · I’m done
                  </Button>
                  {!cur.published && (
                    <p className="t-caption text-center text-ink-2">
                      Publishing the outing finishes the task by itself.
                    </p>
                  )}
                  <button
                    type="button"
                    className="t-caption block w-full py-2 text-center text-ink-2 underline"
                    onClick={() => {
                      if (
                        window.confirm(
                          "Skip the rest of this task? That’s fine. It tells us where Wusool got in the way.",
                        )
                      )
                        act({ action: "finish", pos: cur.pos, gaveUp: true });
                    }}
                  >
                    I’m stuck, skip this task
                  </button>
                </div>
              </>
            )}

            {cur.stage === "questions" && (
              <>
                <h2 className="t-h3 mt-1">Done in the app 🎉</h2>
                <p className="t-body mt-2">
                  A few quick questions about using Wusool and you’re nearly
                  done.
                </p>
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
