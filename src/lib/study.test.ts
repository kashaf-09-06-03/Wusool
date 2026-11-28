import { describe, expect, it } from "vitest";
import { answerKey, netsFromTransfers, scoreNets, SCENARIOS } from "./study";

describe("study answer keys (match the Study Kit, Appendix B)", () => {
  it("scenario A", () => {
    const k = answerKey("A");
    expect(k.total).toBe(12060);
    expect(k.netBefore).toEqual({ ayesha: 7215, mariam: -545, talha: -1835, hamza: -930, sara: -1955, bilal: -1950 });
    expect(k.netAfter).toEqual({ ayesha: 7215, mariam: -545, talha: -1835, hamza: -2070, sara: -815, bilal: -1950 });
  });
  it("scenario B", () => {
    const k = answerKey("B");
    expect(k.total).toBe(12115);
    expect(k.netBefore).toEqual({ zainab: 7281, hira: -564, usman: -1875, ali: -904, fatima: -1976, omar: -1962 });
    expect(k.netAfter).toEqual({ zainab: 7281, hira: -564, usman: -1875, ali: -2074, fatima: -806, omar: -1962 });
    expect(k.consumed).toEqual({ zainab: 2164, hira: 1864, usman: 2075, ali: 2074, fatima: 1976, omar: 1962 });
  });
  it("scores a transfer list", () => {
    const ids = SCENARIOS.A.members.map((m) => m.id);
    const t = [
      { from: "hamza", to: "ayesha", amount: 2070 },
      { from: "bilal", to: "ayesha", amount: 1950 },
      { from: "talha", to: "ayesha", amount: 1835 },
      { from: "sara", to: "ayesha", amount: 815 },
      { from: "mariam", to: "ayesha", amount: 547 },
    ];
    expect(scoreNets(answerKey("A").netAfter, netsFromTransfers(ids, t))).toBe(6);
    expect(scoreNets(answerKey("A").netAfter, netsFromTransfers(ids, t.slice(1)))).toBe(4);
  });
});
