import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";
import { all, db, get, newId, now, run, tx, UPLOAD_DIR } from "./db";
import { AppError, bad, notFound } from "./http";
import { SESSION_COOKIE, DEVICE_COOKIE, pickColor } from "./auth";
import { latestPlan } from "./settlement";
import { membersOf, type Member } from "./outings";
import { answerKey, GROUPS, netsFromTransfers, NET_TOLERANCE, scoreNets, SCENARIOS, type Condition, type GroupId, type ScenarioId } from "@/lib/study";

/**
 * Unmoderated remote study (Phase 3). One participant = one browser (cookie). Every participant does
 * both conditions (Wusool, Manual) on two matched scenarios in a counterbalanced order (GROUPS).
 * Raw answers are stored as JSON; scoring is recomputed at export time, so it can be audited and fixed.
 */

export const STUDY_COOKIE = "wusool_study";
/** Non-httpOnly flag so the client only polls study state when a study is running in this browser. */
export const STUDY_FLAG = "wusool_study_on";

let ready = false;
function ensureSchema() {
  if (ready) return;
  db().exec(`
CREATE TABLE IF NOT EXISTS study_participants (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  token TEXT NOT NULL UNIQUE,
  grp TEXT NOT NULL,
  source TEXT,
  consent TEXT NOT NULL,
  device TEXT,
  background TEXT,
  final TEXT,
  user_id TEXT,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  finished_at TEXT,
  withdrawn_at TEXT
);
CREATE TABLE IF NOT EXISTS study_conditions (
  participant_id TEXT NOT NULL REFERENCES study_participants(id) ON DELETE CASCADE,
  pos INTEGER NOT NULL,
  cond TEXT NOT NULL,
  scen TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT 'intro',
  started_at INTEGER,
  first_result_at INTEGER,
  correction_shown_at INTEGER,
  finished_at INTEGER,
  gave_up INTEGER NOT NULL DEFAULT 0,
  outing_id TEXT,
  first_answer TEXT,
  answer TEXT,
  explain TEXT,
  t6 TEXT,
  questions TEXT,
  hidden_ms INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (participant_id, pos)
);
CREATE TABLE IF NOT EXISTS study_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  participant_id TEXT NOT NULL,
  pos INTEGER,
  t INTEGER NOT NULL,
  type TEXT NOT NULL,
  data TEXT
);
CREATE INDEX IF NOT EXISTS study_events_p ON study_events(participant_id, t);
CREATE TABLE IF NOT EXISTS study_contacts (
  participant_id TEXT PRIMARY KEY,
  contact TEXT NOT NULL,
  created_at TEXT NOT NULL
);
`);
  ready = true;
}

export type Stage = "intro" | "task" | "explain" | "t6" | "questions" | "done";
export interface Participant {
  id: string;
  code: string;
  token: string;
  grp: GroupId;
  source: string | null;
  consent: string;
  device: string | null;
  background: string | null;
  final: string | null;
  user_id: string | null;
  created_at: string;
  last_seen_at: string;
  finished_at: string | null;
  withdrawn_at: string | null;
}
export interface ConditionRow {
  participant_id: string;
  pos: number;
  cond: Condition;
  scen: ScenarioId;
  stage: Stage;
  started_at: number | null;
  first_result_at: number | null;
  correction_shown_at: number | null;
  finished_at: number | null;
  gave_up: number;
  outing_id: string | null;
  first_answer: string | null;
  answer: string | null;
  explain: string | null;
  t6: string | null;
  questions: string | null;
  hidden_ms: number;
}

const cookieOpts = () => ({ httpOnly: true, sameSite: "lax" as const, path: "/", secure: process.env.NODE_ENV === "production" && process.env.WUSOOL_INSECURE_COOKIES !== "1", maxAge: 60 * 60 * 24 * 30 });

/** Balanced assignment: the group with the fewest completed + recently active participants. */
function pickGroup(): GroupId {
  const cutoff = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  const counts: Record<GroupId, number> = { G1: 0, G2: 0, G3: 0, G4: 0 };
  for (const r of all<{ grp: GroupId; n: number }>(
    "SELECT grp, COUNT(*) AS n FROM study_participants WHERE withdrawn_at IS NULL AND (finished_at IS NOT NULL OR last_seen_at > ?) GROUP BY grp",
    cutoff,
  ))
    counts[r.grp] = r.n;
  const min = Math.min(...Object.values(counts));
  const tied = (Object.keys(counts) as GroupId[]).filter((g) => counts[g] === min);
  return tied[crypto.randomInt(0, tied.length)];
}

export async function startParticipant(input: { adult: boolean; agree: boolean; source?: string | null; device?: unknown }) {
  ensureSchema();
  if (!input.adult || !input.agree) throw bad("Please confirm both boxes to take part.");
  const existing = await currentParticipant();
  if (existing && !existing.withdrawn_at) return existing;
  const p = tx(() => {
    const id = newId("sp_");
    const n = (get<{ n: number }>("SELECT COUNT(*) AS n FROM study_participants")?.n ?? 0) + 1;
    const code = `P${String(n).padStart(3, "0")}`;
    const grp = pickGroup();
    const token = crypto.randomBytes(24).toString("base64url");
    run(
      "INSERT INTO study_participants (id, code, token, grp, source, consent, device, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      id,
      code,
      token,
      grp,
      input.source?.slice(0, 40) ?? null,
      JSON.stringify({ adult: true, agree: true, at: now(), version: "remote-v1" }),
      input.device ? JSON.stringify(input.device).slice(0, 2000) : null,
      now(),
      now(),
    );
    GROUPS[grp].forEach((c, i) => run("INSERT INTO study_conditions (participant_id, pos, cond, scen) VALUES (?, ?, ?, ?)", id, i + 1, c.cond, c.scen));
    return get<Participant>("SELECT * FROM study_participants WHERE id = ?", id)!;
  });
  const jar = await cookies();
  jar.set(STUDY_COOKIE, p.token, cookieOpts());
  jar.set(STUDY_FLAG, "1", { ...cookieOpts(), httpOnly: false });
  logEvent(p.id, null, "consent", { grp: p.grp });
  return p;
}

export async function currentParticipant(): Promise<Participant | null> {
  ensureSchema();
  const token = (await cookies()).get(STUDY_COOKIE)?.value;
  if (!token) return null;
  return get<Participant>("SELECT * FROM study_participants WHERE token = ?", token) ?? null;
}

async function requireParticipant(): Promise<Participant> {
  const p = await currentParticipant();
  if (!p || p.withdrawn_at) throw new AppError(401, "NO_STUDY", "Start the study first.");
  run("UPDATE study_participants SET last_seen_at = ? WHERE id = ?", now(), p.id);
  return p;
}

const conditionsOf = (pid: string) => all<ConditionRow>("SELECT * FROM study_conditions WHERE participant_id = ? ORDER BY pos", pid);
function condition(pid: string, pos: number): ConditionRow {
  const c = get<ConditionRow>("SELECT * FROM study_conditions WHERE participant_id = ? AND pos = ?", pid, pos);
  if (!c) throw notFound("No such task.");
  return c;
}
const setStage = (pid: string, pos: number, stage: Stage) => run("UPDATE study_conditions SET stage = ? WHERE participant_id = ? AND pos = ?", stage, pid, pos);

export function logEvent(pid: string, pos: number | null, type: string, data?: unknown, t = Date.now()) {
  ensureSchema();
  run("INSERT INTO study_events (participant_id, pos, t, type, data) VALUES (?, ?, ?, ?, ?)", pid, pos, t, type, data === undefined ? null : JSON.stringify(data).slice(0, 4000));
}

/** Where the participant should be. */
function step(p: Participant, conds: ConditionRow[]): { page: string; pos?: number } {
  if (p.withdrawn_at) return { page: "withdrawn" };
  if (p.finished_at) return { page: "thanks" };
  if (!p.background) return { page: "about" };
  for (const c of conds) if (c.stage !== "done") return { page: "task", pos: c.pos };
  return { page: "final" };
}

export async function studyState() {
  const p = await currentParticipant();
  if (!p) return { participant: null };
  const conds = conditionsOf(p.id);
  const s = step(p, conds);
  const cur = s.pos ? conds.find((c) => c.pos === s.pos)! : null;
  let published = false;
  if (cur?.cond === "wusool" && p.user_id) published = Boolean(publishedOutingFor(p.user_id, cur.started_at));
  return {
    participant: { code: p.code, group: p.grp, finished: Boolean(p.finished_at), withdrawn: Boolean(p.withdrawn_at) },
    step: s,
    conditions: conds.map((c) => ({ pos: c.pos, cond: c.cond, scen: c.scen, stage: c.stage, startedAt: c.started_at, correctionShownAt: c.correction_shown_at, firstResultAt: c.first_result_at, hasFirstAnswer: Boolean(c.first_answer), answer: c.answer ? JSON.parse(c.answer) : c.first_answer ? JSON.parse(c.first_answer) : null })),
    current: cur ? { pos: cur.pos, cond: cur.cond, scen: cur.scen, stage: cur.stage, published } : null,
  };
}

// ---------------------------------------------------------------------------
// Steps
// ---------------------------------------------------------------------------

export async function saveBackground(input: Record<string, unknown>) {
  const p = await requireParticipant();
  run("UPDATE study_participants SET background = ? WHERE id = ?", JSON.stringify(input).slice(0, 6000), p.id);
  logEvent(p.id, null, "background");
  return studyState();
}

/** A fresh app account named after the character the participant plays, signed in on this browser. */
async function signInAppUser(p: Participant, scen: ScenarioId): Promise<string> {
  const s = SCENARIOS[scen];
  const name = s.members.find((m) => m.id === s.you)!.name;
  const userId = newId("u_");
  const phone = `+92399${String(crypto.randomInt(0, 10_000_000)).padStart(7, "0")}`;
  run("INSERT INTO users (id, name, phone, color, onboarded, created_at) VALUES (?, ?, ?, ?, 1, ?)", userId, name, phone, pickColor(phone), now());
  run("INSERT INTO notif_prefs (user_id) VALUES (?)", userId);
  const token = crypto.randomBytes(32).toString("base64url");
  run("INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)", token, userId, now());
  run("UPDATE study_participants SET user_id = ? WHERE id = ?", userId, p.id);
  const jar = await cookies();
  const opts = { httpOnly: true, sameSite: "lax" as const, path: "/", secure: process.env.NODE_ENV === "production" && process.env.WUSOOL_INSECURE_COOKIES !== "1", maxAge: 60 * 60 * 24 * 30 };
  jar.set(SESSION_COOKIE, token, opts);
  jar.set(DEVICE_COOKIE, JSON.stringify([token]), opts);
  return userId;
}

export async function startCondition(pos: number) {
  const p = await requireParticipant();
  const c = condition(p.id, pos);
  if (c.stage === "intro") {
    if (c.cond === "wusool" && !p.user_id) await signInAppUser(p, c.scen);
    else if (c.cond === "wusool" && p.user_id) await signInAppUser(p, c.scen);
    run("UPDATE study_conditions SET stage = 'task', started_at = ? WHERE participant_id = ? AND pos = ?", Date.now(), p.id, pos);
    logEvent(p.id, pos, "task_start", { cond: c.cond, scen: c.scen });
  }
  return studyState();
}

const Transfer = (x: unknown): { from: string; to: string; amount: number } | null => {
  if (!x || typeof x !== "object") return null;
  const t = x as Record<string, unknown>;
  const amount = Math.round(Number(t.amount));
  if (typeof t.from !== "string" || typeof t.to !== "string" || !Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) return null;
  return { from: t.from, to: t.to, amount };
};

/** Manual condition: the first full list triggers the late correction; the second is the final answer. */
export async function submitManual(pos: number, input: { transfers: unknown[]; note?: string; final: boolean }) {
  const p = await requireParticipant();
  const c = condition(p.id, pos);
  if (c.cond !== "manual" || c.stage !== "task") throw bad("This task isn’t open.");
  const transfers = (input.transfers ?? []).map(Transfer).filter((t): t is NonNullable<typeof t> => Boolean(t)).slice(0, 40);
  if (!transfers.length) throw bad("Add at least one payment.");
  const payload = JSON.stringify({ transfers, note: (input.note ?? "").slice(0, 2000), at: Date.now() });
  if (!c.first_answer) {
    run("UPDATE study_conditions SET first_answer = ?, first_result_at = ?, correction_shown_at = ? WHERE participant_id = ? AND pos = ?", payload, Date.now(), Date.now(), p.id, pos);
    logEvent(p.id, pos, "first_answer", { n: transfers.length });
    logEvent(p.id, pos, "correction_shown");
  } else {
    run("UPDATE study_conditions SET answer = ?, finished_at = ?, stage = 'explain' WHERE participant_id = ? AND pos = ?", payload, Date.now(), p.id, pos);
    logEvent(p.id, pos, "final_answer", { n: transfers.length });
  }
  return studyState();
}

/** Wusool condition: the participant first reached "What Wusool understood". */
export async function markWusoolFirstResult(pos: number, outingId: string | null) {
  const p = await requireParticipant();
  const c = condition(p.id, pos);
  if (c.cond !== "wusool" || c.stage !== "task" || c.correction_shown_at) return studyState();
  run("UPDATE study_conditions SET first_result_at = ?, correction_shown_at = ?, outing_id = COALESCE(?, outing_id) WHERE participant_id = ? AND pos = ?", Date.now(), Date.now(), outingId, p.id, pos);
  logEvent(p.id, pos, "correction_shown", { outingId });
  return studyState();
}

function publishedOutingFor(userId: string, since: number | null) {
  const rows = all<{ outing_id: string; published_at: string }>(
    `SELECT p.outing_id, MAX(p.published_at) AS published_at FROM plans p JOIN members m ON m.outing_id = p.outing_id
     WHERE m.user_id = ? AND m.role = 'organizer' GROUP BY p.outing_id ORDER BY published_at DESC`,
    userId,
  );
  return rows.find((r) => !since || Date.parse(r.published_at) >= since - 60_000) ?? null;
}

/** First names → scenario member ids (tolerates "Mariam S", "Hamza Ali", one-letter typos). */
function mapMembers(members: Member[], scen: ScenarioId): Record<string, string> {
  const s = SCENARIOS[scen];
  const out: Record<string, string> = {};
  const lev = (a: string, b: string) => {
    const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) dp[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return dp[a.length][b.length];
  };
  for (const m of members) {
    const first = (m.name.toLowerCase().match(/[a-z]+/) ?? [""])[0];
    const hit = s.members.find((x) => x.id === first) ?? s.members.find((x) => first.length >= 3 && lev(x.id, first) <= 1);
    if (hit && !Object.values(out).includes(hit.id)) out[m.id] = hit.id;
  }
  return out;
}

/** What the Wusool outing settled to, in scenario ids and whole rupees. */
function wusoolResult(outingId: string, scen: ScenarioId) {
  const plan = latestPlan(outingId);
  if (!plan) return null;
  const snap = JSON.parse(plan.snapshot) as { net: Record<string, number>; edges: { from: string; to: string; amount: number }[]; grandTotal?: number; consumed?: Record<string, number> };
  const members = membersOf(outingId, true);
  const map = mapMembers(members, scen);
  const net: Record<string, number> = {};
  for (const [mid, v] of Object.entries(snap.net ?? {})) if (map[mid]) net[map[mid]] = Math.round(v / 100);
  const transfers = (snap.edges ?? []).map((e) => ({ from: map[e.from] ?? `?${e.from}`, to: map[e.to] ?? `?${e.to}`, amount: Math.round(e.amount / 100) }));
  return {
    version: plan.version,
    allocation: plan.allocation,
    routing: plan.routing,
    publishedAt: plan.published_at,
    net,
    transfers,
    memberCount: members.filter((m) => m.status === "active").length,
    unmatched: members.filter((m) => m.status === "active" && !map[m.id]).map((m) => m.name),
  };
}

export async function finishWusool(pos: number, gaveUp = false) {
  const p = await requireParticipant();
  const c = condition(p.id, pos);
  if (c.cond !== "wusool" || c.stage !== "task") throw bad("This task isn’t open.");
  const pub = p.user_id ? publishedOutingFor(p.user_id, c.started_at) : null;
  if (!pub && !gaveUp) throw bad("Publish the outing in Wusool first (or tap “I’m stuck”).", "NOT_PUBLISHED");
  const result = pub ? wusoolResult(pub.outing_id, c.scen) : null;
  run(
    "UPDATE study_conditions SET answer = ?, outing_id = COALESCE(?, outing_id), finished_at = ?, gave_up = ?, stage = 'explain' WHERE participant_id = ? AND pos = ?",
    JSON.stringify({ wusool: result, at: Date.now() }),
    pub?.outing_id ?? null,
    Date.now(),
    gaveUp ? 1 : 0,
    p.id,
    pos,
  );
  logEvent(p.id, pos, gaveUp ? "gave_up" : "finished", { outingId: pub?.outing_id ?? null });
  return studyState();
}

export async function saveExplain(pos: number, input: { amount: number | null; payee: string | null; reason: string }) {
  const p = await requireParticipant();
  const c = condition(p.id, pos);
  if (c.stage !== "explain") throw bad("This step isn’t open.");
  run("UPDATE study_conditions SET explain = ?, stage = ? WHERE participant_id = ? AND pos = ?", JSON.stringify({ ...input, reason: input.reason.slice(0, 1000), at: Date.now() }), c.cond === "wusool" && !c.gave_up ? "t6" : "questions", p.id, pos);
  logEvent(p.id, pos, "explain");
  return studyState();
}

/** T6 (Wusool only): a Wusool request to one debtor, Maaf for another. Detected from the real balance events. */
function t6Status(outingId: string | null, scen: ScenarioId) {
  if (!outingId) return { requested: false, maaf: false };
  const map = mapMembers(membersOf(outingId, true), scen);
  const target = scen === "A" ? { req: "bilal", maaf: "mariam" } : { req: "omar", maaf: "hira" };
  const rows = all<{ debtor_member_id: string; type: string }>(
    "SELECT b.debtor_member_id, e.type FROM balance_events e JOIN balances b ON b.id = e.balance_id WHERE b.outing_id = ? AND e.type IN ('wusool_requested', 'maaf', 'reminded')",
    outingId,
  );
  return {
    requested: rows.some((r) => map[r.debtor_member_id] === target.req && (r.type === "wusool_requested" || r.type === "reminded")),
    maaf: rows.some((r) => map[r.debtor_member_id] === target.maaf && r.type === "maaf"),
  };
}

export async function finishT6(pos: number, skipped: boolean) {
  const p = await requireParticipant();
  const c = condition(p.id, pos);
  if (c.stage !== "t6") throw bad("This step isn’t open.");
  const st = t6Status(c.outing_id, c.scen);
  if (!skipped && !(st.requested && st.maaf)) throw bad(!st.requested ? "Wusool hasn’t seen the request yet." : "Wusool hasn’t seen the Maaf yet.", "T6_INCOMPLETE");
  run("UPDATE study_conditions SET t6 = ?, stage = 'questions' WHERE participant_id = ? AND pos = ?", JSON.stringify({ ...st, skipped, at: Date.now() }), p.id, pos);
  logEvent(p.id, pos, skipped ? "t6_skipped" : "t6_done", st);
  return studyState();
}

export async function t6Check(pos: number) {
  const p = await requireParticipant();
  const c = condition(p.id, pos);
  return t6Status(c.outing_id, c.scen);
}

export async function saveQuestions(pos: number, input: Record<string, unknown>) {
  const p = await requireParticipant();
  const c = condition(p.id, pos);
  if (c.stage !== "questions") throw bad("This step isn’t open.");
  run("UPDATE study_conditions SET questions = ?, stage = 'done' WHERE participant_id = ? AND pos = ?", JSON.stringify(input).slice(0, 10000), p.id, pos);
  logEvent(p.id, pos, "questions");
  return studyState();
}

export async function saveFinal(input: Record<string, unknown> & { contact?: string }) {
  const p = await requireParticipant();
  const { contact, ...rest } = input;
  tx(() => {
    run("UPDATE study_participants SET final = ?, finished_at = ? WHERE id = ?", JSON.stringify(rest).slice(0, 6000), now(), p.id);
    if (typeof contact === "string" && contact.trim()) run("INSERT OR REPLACE INTO study_contacts (participant_id, contact, created_at) VALUES (?, ?, ?)", p.id, contact.trim().slice(0, 200), now());
  });
  logEvent(p.id, null, "finished");
  return studyState();
}

/**
 * Delete the throwaway app account a participant used in the Wusool part: its outings (story, receipts,
 * balances, all cascaded), uploaded files and sessions. Accounts are created only for the study, so nobody
 * else is ever a member of these outings.
 */
function purgeAppUser(userId: string | null) {
  if (!userId) return 0;
  const outings = all<{ id: string }>("SELECT id FROM outings WHERE organizer_user_id = ?", userId).map((o) => o.id);
  const files = outings.flatMap((id) => [
    ...all<{ file_name: string }>("SELECT file_name FROM evidence WHERE outing_id = ?", id),
    ...all<{ file_name: string }>("SELECT file_name FROM photos WHERE outing_id = ?", id),
  ]);
  tx(() => {
    for (const id of outings) run("DELETE FROM outings WHERE id = ?", id);
    run("UPDATE members SET user_id = NULL WHERE user_id = ?", userId);
    run("DELETE FROM users WHERE id = ?", userId);
  });
  for (const f of files) {
    try {
      fs.unlinkSync(path.join(UPLOAD_DIR, path.basename(f.file_name)));
    } catch {
      /* already gone */
    }
  }
  return outings.length;
}

/** Researcher clean-up: remove the app accounts and outings of everyone who withdrew. */
export function purgeWithdrawn() {
  ensureSchema();
  let outings = 0;
  let accounts = 0;
  for (const p of all<{ id: string; user_id: string | null }>("SELECT id, user_id FROM study_participants WHERE withdrawn_at IS NOT NULL AND user_id IS NOT NULL")) {
    outings += purgeAppUser(p.user_id);
    run("UPDATE study_participants SET user_id = NULL WHERE id = ?", p.id);
    accounts++;
  }
  return { accounts, outings };
}

export async function withdraw() {
  const p = await currentParticipant();
  if (!p) return { ok: true };
  withdrawParticipant(p);
  return { ok: true };
}

/** Researcher: withdraw someone by their participant code (e.g. they messaged their code asking to be deleted). */
export function withdrawByCode(code: string) {
  ensureSchema();
  const p = get<Participant>("SELECT * FROM study_participants WHERE code = ?", code.trim().toUpperCase());
  if (!p) throw notFound(`No participant ${code}.`);
  if (!p.withdrawn_at) withdrawParticipant(p);
  return { ok: true, code: p.code };
}

function withdrawParticipant(p: Participant) {
  purgeAppUser(p.user_id);
  tx(() => {
    run("UPDATE study_participants SET user_id = NULL WHERE id = ?", p.id);
    run("UPDATE study_participants SET withdrawn_at = ?, background = NULL, final = NULL, device = NULL WHERE id = ?", now(), p.id);
    run("UPDATE study_conditions SET first_answer = NULL, answer = NULL, explain = NULL, t6 = NULL, questions = NULL WHERE participant_id = ?", p.id);
    run("DELETE FROM study_events WHERE participant_id = ?", p.id);
    run("DELETE FROM study_contacts WHERE participant_id = ?", p.id);
  });
}

export async function recordEvents(events: { t: number; type: string; data?: unknown }[], pos: number | null) {
  const p = await currentParticipant();
  if (!p || p.withdrawn_at) return { ok: false };
  let hidden = 0;
  for (const e of events.slice(0, 200)) {
    if (typeof e?.type !== "string") continue;
    const t = Number.isFinite(e.t) ? Math.round(e.t) : Date.now();
    logEvent(p.id, pos, e.type.slice(0, 40), e.data, t);
    if (e.type === "visible" && e.data && typeof (e.data as { hiddenMs?: number }).hiddenMs === "number") hidden += Math.max(0, Math.min(3_600_000, (e.data as { hiddenMs: number }).hiddenMs));
  }
  if (pos && hidden) run("UPDATE study_conditions SET hidden_ms = hidden_ms + ? WHERE participant_id = ? AND pos = ?", hidden, p.id, pos);
  run("UPDATE study_participants SET last_seen_at = ? WHERE id = ?", now(), p.id);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Export (researchers only)
// ---------------------------------------------------------------------------

export function checkAdmin(key: string | null) {
  const want = process.env.STUDY_ADMIN_KEY;
  if (!want) throw new AppError(403, "NO_ADMIN", "Set STUDY_ADMIN_KEY on the server to enable the researcher view.");
  const a = Buffer.from(String(key ?? ""));
  const b = Buffer.from(want);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new AppError(403, "BAD_KEY", "Wrong key.");
}

const J = <T,>(s: string | null): T | null => {
  try {
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
};
const sec = (a: number | null | undefined, b: number | null | undefined) => (a && b && b >= a ? Math.round((b - a) / 100) / 10 : null);

const SUS_SCORE = (r: number[] | undefined) => {
  if (!r || r.length !== 10 || r.some((x) => !(x >= 1 && x <= 5))) return null;
  return r.reduce((s, x, i) => s + (i % 2 === 0 ? x - 1 : 5 - x), 0) * 2.5;
};
const mean = (xs: (number | null | undefined)[]) => {
  const v = xs.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  return v.length === xs.length && v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null;
};

interface Q {
  tlx?: Record<string, number>;
  ratings?: Record<string, number>;
  sus?: number[];
  ueq?: number[];
  open?: Record<string, string>;
}

/** One scored row per participant × condition (long format). */
export function conditionRows() {
  ensureSchema();
  const ps = all<Participant>("SELECT * FROM study_participants WHERE withdrawn_at IS NULL ORDER BY created_at");
  const rows: Record<string, unknown>[] = [];
  for (const p of ps) {
    for (const c of conditionsOf(p.id)) {
      const key = answerKey(c.scen);
      const ids = SCENARIOS[c.scen].members.map((m) => m.id);
      const first = J<{ transfers: { from: string; to: string; amount: number }[] }>(c.first_answer);
      const ans = J<{ transfers?: { from: string; to: string; amount: number }[]; wusool?: ReturnType<typeof wusoolResult> }>(c.answer);
      let nets: Record<string, number> | null = null;
      let transfers: { from: string; to: string; amount: number }[] = [];
      if (c.cond === "manual" && ans?.transfers) (transfers = ans.transfers), (nets = netsFromTransfers(ids, transfers));
      if (c.cond === "wusool" && ans?.wusool) (transfers = ans.wusool.transfers), (nets = ans.wusool.net);
      const firstNets = c.cond === "manual" && first ? netsFromTransfers(ids, first.transfers) : null;
      const correct = nets ? scoreNets(key.netAfter, nets) : 0;
      const exp = J<{ amount: number | null; payee: string | null; reason: string }>(c.explain);
      const who = SCENARIOS[c.scen].explainer.personId;
      const owes = -key.netAfter[who];
      const q = J<Q>(c.questions) ?? {};
      const tlx = q.tlx ?? {};
      const t6 = J<{ requested: boolean; maaf: boolean; skipped: boolean }>(c.t6);
      const ev = all<{ t: number; type: string; data: string | null }>("SELECT t, type, data FROM study_events WHERE participant_id = ? AND pos = ? ORDER BY t", p.id, c.pos);
      const apis = ev.filter((e) => e.type === "api").map((e) => ({ t: e.t, ...(J<{ m: string; u: string; s: number }>(e.data) ?? { m: "", u: "", s: 0 }) }));
      const mut = apis.filter((a) => a.m !== "GET");
      const fixAfter = c.correction_shown_at ? mut.find((a) => a.t >= c.correction_shown_at! && a.s < 400 && /\/correction|\/expenses\/|\/questions\//.test(a.u)) : undefined;
      const ueq = q.ueq;
      const ueqVals = ueq && ueq.length === 8 ? ueq.map((x) => x - 4) : null;
      const stories = c.outing_id ? all<{ transcript: string; mode: string; interpreter: string | null }>("SELECT transcript, mode, interpreter FROM narratives WHERE outing_id = ? ORDER BY created_at", c.outing_id) : [];
      const engines = c.outing_id ? all<{ engine: string | null }>("SELECT engine FROM evidence WHERE outing_id = ?", c.outing_id).map((e) => e.engine ?? "none") : [];
      rows.push({
        participant: p.code,
        group: p.grp,
        position: c.pos,
        condition: c.cond,
        scenario: c.scen,
        stage: c.stage,
        completed: c.stage === "done" ? 1 : 0,
        gave_up: c.gave_up,
        time_total_s: sec(c.started_at, c.cond === "wusool" ? (ans?.wusool?.publishedAt ? Date.parse(ans.wusool.publishedAt) : c.finished_at) : c.finished_at),
        time_to_done_click_s: sec(c.started_at, c.finished_at),
        time_first_result_s: sec(c.started_at, c.first_result_at),
        time_correction_s: c.cond === "manual" ? sec(c.correction_shown_at, c.finished_at) : sec(c.correction_shown_at, fixAfter?.t ?? null),
        hidden_s: Math.round(c.hidden_ms / 100) / 10,
        people_correct: correct,
        fully_correct: correct === 6 ? 1 : 0,
        first_people_correct_vs_before: firstNets ? scoreNets(key.netBefore, firstNets) : null,
        transfers_n: transfers.length || null,
        nets: nets ? ids.map((m) => `${m}:${nets![m] ?? ""}`).join(" ") : "",
        published_version: ans?.wusool?.version ?? null,
        allocation: ans?.wusool?.allocation ?? null,
        routing: ans?.wusool?.routing ?? null,
        unmatched_members: ans?.wusool?.unmatched?.join("|") ?? "",
        explain_amount_ok: exp?.amount != null ? (Math.abs(Math.abs(exp.amount) - owes) <= NET_TOLERANCE ? 1 : 0) : null,
        explain_payee_ok: exp?.payee ? (transfers.some((t) => t.from === who && t.to === exp.payee) ? 1 : 0) : null,
        explain_reason: exp?.reason ?? "",
        t6_request: t6 ? (t6.requested ? 1 : 0) : null,
        t6_maaf: t6 ? (t6.maaf ? 1 : 0) : null,
        tlx_mental: tlx.mental ?? null,
        tlx_physical: tlx.physical ?? null,
        tlx_temporal: tlx.temporal ?? null,
        tlx_performance: tlx.performance ?? null,
        tlx_effort: tlx.effort ?? null,
        tlx_frustration: tlx.frustration ?? null,
        tlx_raw: mean([tlx.mental, tlx.physical, tlx.temporal, tlx.performance, tlx.effort, tlx.frustration]),
        seq: q.ratings?.seq ?? null,
        q1_confident: q.ratings?.q1 ?? null,
        q2_understood: q.ratings?.q2 ?? null,
        q3_control: q.ratings?.q3 ?? null,
        q4_comfort_sending: q.ratings?.q4 ?? null,
        sus: SUS_SCORE(q.sus),
        q5_trusted: q.ratings?.q5 ?? null,
        q6_fix_easy: q.ratings?.q6 ?? null,
        q7_asking_easier: q.ratings?.q7 ?? null,
        q8_would_use: q.ratings?.q8 ?? null,
        ueq_pragmatic: ueqVals ? mean(ueqVals.slice(0, 4)) : null,
        ueq_hedonic: ueqVals ? mean(ueqVals.slice(4)) : null,
        ueq_overall: ueqVals ? mean(ueqVals) : null,
        story_engine: [...new Set(stories.map((x) => x.interpreter ?? "none"))].join("|"),
        receipt_engine: [...new Set(engines)].join("|"),
        story_mode: [...new Set(stories.map((x) => x.mode))].join("|"),
        story_runs: stories.length,
        story_text: stories.at(-1)?.transcript ?? "",
        api_calls: mut.length,
        api_errors: apis.filter((a) => a.s >= 400).length,
        corrections_sent: mut.filter((a) => /\/correction/.test(a.u)).length,
        questions_answered: mut.filter((a) => /\/questions\//.test(a.u)).length,
        card_opens: ev.filter((e) => e.type === "card_open").length,
        calc_uses: ev.filter((e) => e.type === "calc").length,
        notes: c.cond === "manual" ? (J<{ note?: string }>(c.answer)?.note ?? "") : "",
        open_hardest: q.open?.hardest ?? "",
        open_unsure: q.open?.unsure ?? "",
      });
    }
  }
  return rows;
}

/** One row per participant (wide), with background and final answers. */
export function participantRows() {
  ensureSchema();
  const ps = all<Participant>("SELECT * FROM study_participants WHERE withdrawn_at IS NULL ORDER BY created_at");
  return ps.map((p) => {
    const bg = J<Record<string, unknown>>(p.background) ?? {};
    const fin = J<Record<string, unknown>>(p.final) ?? {};
    const dev = J<{ w?: number; h?: number; touch?: boolean; ua?: string }>(p.device) ?? {};
    const conds = conditionsOf(p.id);
    return {
      participant: p.code,
      group: p.grp,
      source: p.source ?? "",
      started: p.created_at,
      finished: p.finished_at ?? "",
      completed: p.finished_at ? 1 : 0,
      wusool_position: conds.find((c) => c.cond === "wusool")?.pos ?? null,
      wusool_scenario: conds.find((c) => c.cond === "wusool")?.scen ?? null,
      device: dev.touch && (dev.w ?? 0) < 820 ? "phone" : dev.touch ? "tablet" : "desktop",
      screen: dev.w ? `${dev.w}x${dev.h}` : "",
      attention_ok: bg.attention === "sometimes" ? 1 : bg.attention ? 0 : null,
      ...Object.fromEntries(Object.entries(bg).filter(([k]) => k !== "attention").map(([k, v]) => [`bg_${k}`, Array.isArray(v) ? v.join("|") : v])),
      ...Object.fromEntries(Object.entries(fin).map(([k, v]) => [`final_${k}`, Array.isArray(v) ? v.join("|") : v])),
    };
  });
}

export function eventRows() {
  ensureSchema();
  return all<{ code: string; pos: number | null; t: number; type: string; data: string | null }>(
    "SELECT p.code, e.pos, e.t, e.type, e.data FROM study_events e JOIN study_participants p ON p.id = e.participant_id WHERE p.withdrawn_at IS NULL ORDER BY p.created_at, e.t",
  ).map((e) => ({ participant: e.code, position: e.pos, iso: new Date(e.t).toISOString(), t: e.t, type: e.type, data: e.data ?? "" }));
}

export function adminSummary() {
  ensureSchema();
  const ps = all<Participant>("SELECT * FROM study_participants ORDER BY created_at DESC");
  const groups: Record<string, { started: number; completed: number }> = { G1: { started: 0, completed: 0 }, G2: { started: 0, completed: 0 }, G3: { started: 0, completed: 0 }, G4: { started: 0, completed: 0 } };
  for (const p of ps) if (!p.withdrawn_at) (groups[p.grp].started++, p.finished_at && groups[p.grp].completed++);
  const mins = ps.filter((p) => p.finished_at && !p.withdrawn_at).map((p) => (Date.parse(p.finished_at!) - Date.parse(p.created_at)) / 60000).sort((a, b) => a - b);
  const median = mins.length ? Math.round(mins.length % 2 ? mins[(mins.length - 1) / 2] : (mins[mins.length / 2 - 1] + mins[mins.length / 2]) / 2) : null;
  return {
    groups,
    medianMinutes: median,
    contacts: all<{ code: string; contact: string }>("SELECT p.code, c.contact FROM study_contacts c JOIN study_participants p ON p.id = c.participant_id ORDER BY p.created_at"),
    participants: ps.map((p) => ({
      code: p.code,
      group: p.grp,
      started: p.created_at,
      lastSeen: p.last_seen_at,
      finished: p.finished_at,
      withdrawn: p.withdrawn_at,
      stages: conditionsOf(p.id).map((c) => `${c.cond[0].toUpperCase()}${c.scen}:${c.stage}`).join(" → "),
    })),
  };
}

export function toCsv(rows: Record<string, unknown>[]): string {
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const esc = (v: unknown) => {
    if (v === null || v === undefined) return "";
    const s = String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n") + "\n";
}

void setStage;
