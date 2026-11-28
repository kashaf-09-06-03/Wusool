/**
 * Phase 3 study scenarios. Two isomorphic outings (A "Do Darya Night", B "Port Grand Evening"), both
 * synthetic. Each is used once per participant: one with Wusool, one with the manual method.
 * Answer keys are computed by the same ledger engine (whole rupees, tax and service pro-rata).
 */
import { computeLedger, type LedgerExpense, type LedgerMember } from "./ledger";
import { rupees } from "./money";
import { KOLACHI_ITEMS, SAMPLE_EXPENSES, SAMPLE_MEMBERS } from "./sample";

export type ScenarioId = "A" | "B";

export interface Scenario {
  id: ScenarioId;
  title: string;
  place: string;
  you: string; // member id the participant plays
  members: LedgerMember[];
  /** Rows of the "who paid / who it was for" table. */
  expensesCard: { what: string; payer: string; forWhom: string; evidence?: string }[];
  /** "Who had what" at the restaurant. */
  dishes: string[];
  /** Evidence images (in /public/study). */
  images: { file: string; label: string }[];
  correction: { from: string; text: string };
  /** Asked after the task: "why do I owe this much?" */
  explainer: { personId: string };
  expenses: (ridePayer?: string) => LedgerExpense[];
  ridePayerBefore: string;
  ridePayerAfter: string;
}

const only = (...ids: string[]) => ids.map((memberId) => ({ memberId, weight: 1 }));

function aExpenses(ridePayer = "hamza"): LedgerExpense[] {
  return SAMPLE_EXPENSES.map((e) => (e.id === "careem" ? { ...e, payers: [{ memberId: ridePayer, amount: rupees(1140) }] } : e));
}

export const B_MEMBERS: LedgerMember[] = [
  { id: "zainab", name: "Zainab" },
  { id: "hira", name: "Hira" },
  { id: "usman", name: "Usman" },
  { id: "ali", name: "Ali" },
  { id: "fatima", name: "Fatima" },
  { id: "omar", name: "Omar" },
];
const ALL_B = B_MEMBERS.map((m) => m.id);

/** BBQ Tonight receipt lines (14). Same structure as Kolachi: 3 shared by all, 2 by pairs, 9 individual. */
export const BBQ_ITEMS: { name: string; qty: number; price: number; who: string[] }[] = [
  { name: "Chicken tikka platter", qty: 1, price: 2280, who: ALL_B },
  { name: "Roghni naan", qty: 6, price: 480, who: ALL_B },
  { name: "Kachumber salad", qty: 1, price: 180, who: ALL_B },
  { name: "Reshmi kabab", qty: 1, price: 960, who: ["zainab", "fatima"] },
  { name: "Pepsi 1.5L", qty: 1, price: 320, who: ["ali", "usman"] },
  { name: "Mint lemonade", qty: 1, price: 165, who: ["fatima"] },
  { name: "Chicken boti", qty: 1, price: 595, who: ["zainab"] },
  { name: "Peach iced tea", qty: 1, price: 380, who: ["omar"] },
  { name: "Bihari kabab", qty: 1, price: 545, who: ["omar"] },
  { name: "Fried fish", qty: 1, price: 725, who: ["hira"] },
  { name: "Gulab jamun", qty: 1, price: 170, who: ["hira"] },
  { name: "Chicken handi (half)", qty: 1, price: 695, who: ["ali"] },
  { name: "Gulab jamun", qty: 1, price: 170, who: ["ali"] },
  { name: "Mutton tikka", qty: 1, price: 835, who: ["usman"] },
];

function bExpenses(ridePayer = "ali"): LedgerExpense[] {
  return [
    {
      id: "bbq",
      title: "BBQ Tonight dinner",
      payers: [{ memberId: "zainab", amount: rupees(9445) }],
      items: BBQ_ITEMS.map((it, i) => ({ id: `b${i + 1}`, name: it.name, quantity: it.qty, lineTotal: rupees(it.price), shares: only(...it.who) })),
      charges: [
        { id: "b-tax", kind: "tax", label: "Sales tax (as printed, sample)", amount: rupees(680) },
        { id: "b-svc", kind: "service", label: "Service charge (as printed, sample)", amount: rupees(265) },
      ],
      declaredTotal: rupees(9445),
    },
    {
      id: "careem",
      title: "Careem to Port Grand",
      payers: [{ memberId: ridePayer, amount: rupees(1170) }],
      items: [{ id: "c1", name: "Ride fare", lineTotal: rupees(1170), shares: only("ali", "fatima", "omar") }],
      charges: [],
      declaredTotal: rupees(1170),
    },
    {
      id: "chai",
      title: "Chai & bun kebab",
      payers: [{ memberId: "hira", amount: rupees(1300) }],
      items: [
        { id: "ch1", name: "Doodh patti chai", quantity: 4, lineTotal: rupees(480), shares: only("zainab", "hira", "usman", "fatima") },
        { id: "ch2", name: "Bun kebab", quantity: 4, lineTotal: rupees(720), shares: only("zainab", "hira", "usman", "fatima") },
      ],
      charges: [{ id: "ch-tax", kind: "tax", label: "Tax (as printed, sample)", amount: rupees(100) }],
      declaredTotal: rupees(1300),
    },
    {
      id: "parking",
      title: "Parking",
      payers: [{ memberId: "usman", amount: rupees(200) }],
      items: [{ id: "p1", name: "Parking", lineTotal: rupees(200), shares: only("usman", "zainab") }],
      charges: [],
      declaredTotal: rupees(200),
    },
  ];
}

void KOLACHI_ITEMS;

export const SCENARIOS: Record<ScenarioId, Scenario> = {
  A: {
    id: "A",
    title: "Do Darya Night",
    place: "Do Darya",
    you: "ayesha",
    members: SAMPLE_MEMBERS,
    expensesCard: [
      { what: "Dinner at Kolachi", payer: "Ayesha (you)", forWhom: "See who had what below. Sales tax and service charge are split in proportion to what each person ordered.", evidence: "Receipt 1" },
      { what: "Careem to Sea View", payer: "Hamza", forWhom: "Hamza, Sara and Bilal, equally", evidence: "Ride screenshot" },
      { what: "Chai and paratha", payer: "Mariam", forWhom: "Mariam, Ayesha, Talha and Sara, equally", evidence: "Receipt 2" },
      { what: "Parking, PKR 200", payer: "Talha", forWhom: "Talha and Ayesha, equally", evidence: "No receipt" },
    ],
    dishes: [
      "Everyone shared: chicken karahi, naan, raita",
      "Ayesha and Sara shared: fish tikka",
      "Hamza and Talha shared: soft drink 1.5L",
      "Ayesha: malai boti",
      "Sara: fresh lime",
      "Bilal: mint margarita, seekh kabab",
      "Mariam: prawn tempura, one kulfi",
      "Hamza: mutton chops, one kulfi",
      "Talha: beef bihari boti",
    ],
    images: [
      { file: "kolachi-receipt-SAMPLE.jpg", label: "Receipt 1 · Kolachi" },
      { file: "chai-paratha-receipt-SAMPLE.jpg", label: "Receipt 2 · Chai & paratha" },
      { file: "careem-ride-SAMPLE.png", label: "Ride screenshot · Careem" },
    ],
    correction: { from: "Sara", text: "wait, I paid for the Careem, not Hamza!" },
    explainer: { personId: "talha" },
    expenses: aExpenses,
    ridePayerBefore: "hamza",
    ridePayerAfter: "sara",
  },
  B: {
    id: "B",
    title: "Port Grand Evening",
    place: "Port Grand",
    you: "zainab",
    members: B_MEMBERS,
    expensesCard: [
      { what: "Dinner at BBQ Tonight", payer: "Zainab (you)", forWhom: "See who had what below. Sales tax and service charge are split in proportion to what each person ordered.", evidence: "Receipt 1" },
      { what: "Careem to Port Grand", payer: "Ali", forWhom: "Ali, Fatima and Omar, equally", evidence: "Ride screenshot" },
      { what: "Chai and bun kebab", payer: "Hira", forWhom: "Hira, Zainab, Usman and Fatima, equally", evidence: "Receipt 2" },
      { what: "Parking, PKR 200", payer: "Usman", forWhom: "Usman and Zainab, equally", evidence: "No receipt" },
    ],
    dishes: [
      "Everyone shared: chicken tikka platter, roghni naan, kachumber salad",
      "Zainab and Fatima shared: reshmi kabab",
      "Ali and Usman shared: Pepsi 1.5L",
      "Zainab: chicken boti",
      "Fatima: mint lemonade",
      "Omar: peach iced tea, bihari kabab",
      "Hira: fried fish, one gulab jamun",
      "Ali: chicken handi (half), one gulab jamun",
      "Usman: mutton tikka",
    ],
    images: [
      { file: "bbq-tonight-receipt-SAMPLE.jpg", label: "Receipt 1 · BBQ Tonight" },
      { file: "chai-bunkebab-receipt-SAMPLE.jpg", label: "Receipt 2 · Chai & bun kebab" },
      { file: "careem-ride-B-SAMPLE.png", label: "Ride screenshot · Careem" },
    ],
    correction: { from: "Fatima", text: "wait, I paid for the Careem, not Ali!" },
    explainer: { personId: "usman" },
    expenses: bExpenses,
    ridePayerBefore: "ali",
    ridePayerAfter: "fatima",
  },
};

export interface AnswerKey {
  total: number;
  /** Whole rupees; positive = is owed. */
  netBefore: Record<string, number>;
  netAfter: Record<string, number>;
  consumed: Record<string, number>;
}

const toRupees = (r: Record<string, number>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Math.round(v / 100)]));

export function answerKey(id: ScenarioId): AnswerKey {
  const s = SCENARIOS[id];
  const before = computeLedger({ members: s.members, expenses: s.expenses(s.ridePayerBefore), allocation: "actual", rounding: "rupee" });
  const after = computeLedger({ members: s.members, expenses: s.expenses(s.ridePayerAfter), allocation: "actual", rounding: "rupee" });
  return { total: Math.round(after.grandTotal / 100), netBefore: toRupees(before.net), netAfter: toRupees(after.net), consumed: toRupees(after.consumed) };
}

/** Tolerance for counting a person's net as correct (rounding). */
export const NET_TOLERANCE = 5;

/** Nets (whole rupees) implied by a list of transfers. */
export function netsFromTransfers(memberIds: readonly string[], transfers: readonly { from: string; to: string; amount: number }[]): Record<string, number> {
  const net: Record<string, number> = Object.fromEntries(memberIds.map((m) => [m, 0]));
  for (const t of transfers) {
    if (!(t.from in net) || !(t.to in net) || t.from === t.to || !(t.amount > 0)) continue;
    net[t.from] += t.amount; // paying someone settles what you owe → net moves up toward 0
    net[t.to] -= t.amount;
  }
  // A settlement list says "from pays to": the payer owed, so their outing net is the negative of what they send.
  return Object.fromEntries(Object.entries(net).map(([k, v]) => [k, -v]));
}

/** Number of people (0–6) whose net is within tolerance of the key. */
export function scoreNets(key: Record<string, number>, nets: Record<string, number>): number {
  return Object.keys(key).filter((m) => nets[m] !== undefined && Math.abs(nets[m] - key[m]) <= NET_TOLERANCE).length;
}

/** Latin-square style groups: G1 W-A then M-B; G2 W-B then M-A; G3 M-A then W-B; G4 M-B then W-A. */
export const GROUPS = {
  G1: [{ cond: "wusool", scen: "A" }, { cond: "manual", scen: "B" }],
  G2: [{ cond: "wusool", scen: "B" }, { cond: "manual", scen: "A" }],
  G3: [{ cond: "manual", scen: "A" }, { cond: "wusool", scen: "B" }],
  G4: [{ cond: "manual", scen: "B" }, { cond: "wusool", scen: "A" }],
} as const satisfies Record<string, readonly { cond: "wusool" | "manual"; scen: ScenarioId }[]>;
export type GroupId = keyof typeof GROUPS;
export type Condition = "wusool" | "manual";

/** The receipts typed out, as the starting text of the notes pad in the by-hand part. */
export function receiptText(id: ScenarioId): string {
  const s = SCENARIOS[id];
  const R = (p: number) => (p / 100).toLocaleString("en-US");
  const out: string[] = [];
  for (const e of s.expenses(s.ridePayerBefore)) {
    if (e.id === "parking") continue;
    out.push(`${e.title.toUpperCase()}`);
    for (const it of e.items) out.push(`  ${it.quantity && it.quantity > 1 ? `${it.quantity} x ` : ""}${it.name}  ${R(it.lineTotal)}`);
    const sub = e.items.reduce((a, it) => a + it.lineTotal, 0);
    if (e.charges.length) {
      out.push(`  Subtotal  ${R(sub)}`);
      for (const c of e.charges) out.push(`  ${c.label.replace(/ \(as printed, sample\)/, "")}  ${R(c.amount)}`);
    }
    out.push(`  Total  ${R(e.declaredTotal ?? sub)}`, "");
  }
  out.push("PARKING (no receipt)  200", "", "My working:", "");
  return out.join("\n");
}
