import { describe, expect, it } from "vitest";
import { findsKey, grep, judge, ORDER } from "../src/campaign/interview-rules";
import { en, ja } from "../src/campaign/text";

describe("C6 interview rules", () => {
  it("every question has at least one answer that moves it on", () => {
    for (const q of ORDER) {
      const ways = [judge(q, "deny", "", true), ...["night", "car", "gate", "haruki", "key", "window"].map((a) => judge(q, "explain", a, true)), ...["bullet", "dashcam", "roster"].map((a) => judge(q, "show", a, true))];
      expect(ways, q).toContain("ok");
    }
  });

  it("denying is only right where there's no proof", () => {
    expect(ORDER.filter((q) => judge(q, "deny", "", false) === "ok")).toEqual(["gate"]);
  });

  it("the key question is locked until its name is grepped", () => {
    expect(judge("key", "explain", "nightowl", false)).toBe("locked");
    expect(judge("key", "explain", "nightowl", true)).toBe("ok");
    expect(judge("key", "explain", "window", false)).toBe("miss");
  });

  it("unknown arguments list what the player has instead of costing a guess", () => {
    expect(judge("night", "explain", "astrology", false)).toBe("things");
    expect(judge("night", "show", "receipt", false)).toBe("evidence");
  });

  it("the history in both languages answers the key question", () => {
    for (const t of [en, ja]) {
      const hits = grep(t.c6.history, "nightowl");
      expect(hits.length).toBeGreaterThan(0);
      expect(findsKey("nightowl", hits)).toBe(true);
      expect(findsKey("owl", grep(t.c6.history, "owl"))).toBe(false);
    }
  });

  it("every question has its lines in both languages", () => {
    for (const t of [en, ja]) for (const q of ORDER) expect(t.c6.qs[q].ask.length).toBeGreaterThan(0);
  });
});

describe("campaign speakers", () => {
  it("every [who, line] pair in every chapter names a known speaker", () => {
    const pairs = (o: unknown): string[] => {
      if (Array.isArray(o)) {
        if (o.length === 2 && typeof o[0] === "string" && typeof o[1] === "string" && /^[a-z]+$/.test(o[0]) && o[0].length < 10) return [o[0]];
        return o.flatMap(pairs);
      }
      if (o && typeof o === "object") return Object.values(o).flatMap(pairs);
      return [];
    };
    for (const t of [en, ja]) {
      const chapters = [t.c2, t.c3, t.c4, t.c5, t.c6, t.c7, t.c8];
      for (const who of pairs(chapters)) expect(Object.keys(t.names), who).toContain(who);
    }
  });
});
