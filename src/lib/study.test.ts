import { describe, expect, it } from "vitest";
import { answerKey, netsFromTransfers, scoreNets, SCENARIOS } from "./study";

describe("study task answer keys", () => {
  it("A and B are the same task with different names", () => {
    const a = answerKey("A");
    const b = answerKey("B");
    expect(a.total).toBe(2330);
    expect(b.total).toBe(2330);
    expect(a.net).toEqual({ ayesha: 1553, sara: -661, hamza: -892 });
    expect(b.net).toEqual({ zainab: 1553, fatima: -661, ali: -892 });
  });
  it("scores a transfer list", () => {
    const ids = SCENARIOS.A.members.map((m) => m.id);
    const right = [
      { from: "hamza", to: "ayesha", amount: 892 },
      { from: "sara", to: "ayesha", amount: 661 },
    ];
    expect(netsFromTransfers(ids, right)).toEqual({ ayesha: 1553, sara: -661, hamza: -892 });
    expect(scoreNets(answerKey("A").net, netsFromTransfers(ids, right))).toBe(3);
    // An equal split (777 each) gets the two friends wrong; only your own total still adds up.
    const equal = [
      { from: "hamza", to: "ayesha", amount: 777 },
      { from: "sara", to: "ayesha", amount: 777 },
    ];
    expect(scoreNets(answerKey("A").net, netsFromTransfers(ids, equal))).toBe(1);
  });

});
