/**
 * Phase 3 study task. Two matched versions (A "Snack Shack", B "Bun and Co"), both synthetic. Each participant
 * does one of them in Wusool (balanced across participants). Answer keys come from the same ledger engine
 * (whole rupees, tax pro-rata).
 */
import { computeLedger, type LedgerExpense, type LedgerMember } from "./ledger";
import { rupees } from "./money";

export type ScenarioId = "A" | "B";

/**
 * The small study task, in two matched versions (A and B): three friends, one 4-line receipt with sales tax,
 * "you" paid. Same prices and structure, different names and dishes, so they can be counterbalanced.
 */
export interface Scenario {
  id: ScenarioId;
  title: string;
  place: string;
  you: string; // member id the participant plays
  members: LedgerMember[];
  /** "Who had what", one line each, shown on screen the whole time. */
  lines: string[];
  image: { file: string; label: string };
  /** Asked after the task: "why do I owe this much?" */
  explainer: { personId: string };
  expenses: () => LedgerExpense[];
}

const only = (...ids: string[]) => ids.map((memberId) => ({ memberId, weight: 1 }));

function task(id: ScenarioId, vendor: string, items: [string, string[]][]): () => LedgerExpense[] {
  const prices = [650, 450, 550, 360];
  return () => [
    {
      id: "receipt",
      title: vendor,
      payers: [{ memberId: id === "A" ? "ayesha" : "zainab", amount: rupees(2330) }],
      items: items.map(([name, who], i) => ({ id: `i${i + 1}`, name, quantity: 1, lineTotal: rupees(prices[i]), shares: only(...who) })),
      charges: [{ id: "tax", kind: "tax", label: "Sales tax", amount: rupees(320) }],
      declaredTotal: rupees(2330),
    },
  ];
}

export const SCENARIOS: Record<ScenarioId, Scenario> = {
  A: {
    id: "A",
    title: "Snack Shack",
    place: "Boat Basin",
    you: "ayesha",
    members: [
      { id: "ayesha", name: "Ayesha" },
      { id: "sara", name: "Sara" },
      { id: "hamza", name: "Hamza" },
    ],
    lines: ["You paid the whole bill (PKR 2,330)", "Hamza had the zinger burger", "Sara had the chicken shawarma", "You had the club sandwich", "All three shared the large fries", "Tax is split by what each person ordered"],
    image: { file: "task-A-receipt-SAMPLE.jpg", label: "Receipt · Snack Shack" },
    explainer: { personId: "hamza" },
    expenses: task("A", "Snack Shack", [
      ["Zinger Burger", ["hamza"]],
      ["Chicken Shawarma", ["sara"]],
      ["Club Sandwich", ["ayesha"]],
      ["Large Fries", ["ayesha", "sara", "hamza"]],
    ]),
  },
  B: {
    id: "B",
    title: "Bun and Co",
    place: "Clifton",
    you: "zainab",
    members: [
      { id: "zainab", name: "Zainab" },
      { id: "fatima", name: "Fatima" },
      { id: "ali", name: "Ali" },
    ],
    lines: ["You paid the whole bill (PKR 2,330)", "Ali had the beef burger", "Fatima had the chicken wrap", "You had the grilled sandwich", "All three shared the loaded fries", "Tax is split by what each person ordered"],
    image: { file: "task-B-receipt-SAMPLE.jpg", label: "Receipt · Bun and Co" },
    explainer: { personId: "ali" },
    expenses: task("B", "Bun and Co", [
      ["Beef Burger", ["ali"]],
      ["Chicken Wrap", ["fatima"]],
      ["Grilled Sandwich", ["zainab"]],
      ["Loaded Fries", ["zainab", "fatima", "ali"]],
    ]),
  },
};

export interface AnswerKey {
  total: number;
  /** Whole rupees; positive = is owed. */
  net: Record<string, number>;
  consumed: Record<string, number>;
}

const toRupees = (r: Record<string, number>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Math.round(v / 100)]));

export function answerKey(id: ScenarioId): AnswerKey {
  const s = SCENARIOS[id];
  const l = computeLedger({ members: s.members, expenses: s.expenses(), allocation: "actual", rounding: "rupee" });
  return { total: Math.round(l.grandTotal / 100), net: toRupees(l.net), consumed: toRupees(l.consumed) };
}

/** Tolerance for counting a person's net as correct (rounding). */
export const NET_TOLERANCE = 5;

/** Nets (whole rupees) implied by a list of transfers ("from pays to"). */
export function netsFromTransfers(memberIds: readonly string[], transfers: readonly { from: string; to: string; amount: number }[]): Record<string, number> {
  const net: Record<string, number> = Object.fromEntries(memberIds.map((m) => [m, 0]));
  for (const t of transfers) {
    if (!(t.from in net) || !(t.to in net) || t.from === t.to || !(t.amount > 0)) continue;
    net[t.from] -= t.amount;
    net[t.to] += t.amount;
  }
  // Whoever sends money owed it (negative net); whoever receives it was owed (positive net).
  return net;
}

/** Number of people whose net is within tolerance of the key. */
export function scoreNets(key: Record<string, number>, nets: Record<string, number>): number {
  return Object.keys(key).filter((m) => nets[m] !== undefined && Math.abs(nets[m] - key[m]) <= NET_TOLERANCE).length;
}

/** Everyone does the Wusool part; half get task version A, half B (same task, different names and dishes). */
export const GROUPS = {
  G1: [{ cond: "wusool", scen: "A" }],
  G2: [{ cond: "wusool", scen: "B" }],
} as const satisfies Record<string, readonly { cond: "wusool"; scen: ScenarioId }[]>;
export type GroupId = keyof typeof GROUPS;
export type Condition = "wusool" | "manual";
