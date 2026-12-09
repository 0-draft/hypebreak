import { afterEach, describe, expect, it } from "vitest";
import { ERAS, eraPack, setEra } from "../src/game/era";
import { Game } from "../src/game/game";
import { buildContent } from "../src/game/missions";
import { setLocale } from "../src/i18n";
import { en } from "../src/i18n/en";
import { ja } from "../src/i18n/ja";

/** deterministic rng so toasts/QTE order are reproducible */
function seeded(seed = 1): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function setup(mission = 0) {
  const g = new Game({ rng: seeded(), typeMs: 0 });
  const lines: string[] = [];
  const modals: (string | null)[] = [];
  g.on("line", ({ line }) => lines.push(line.text));
  g.on("modal", (m) => modals.push(m?.title ?? null));
  g.newGame(mission);
  const step = async (ms: number) => {
    for (let t = 0; t < ms; t += 50) {
      g.update(50);
      await Promise.resolve();
      await Promise.resolve();
    }
  };
  return { g, lines, modals, step };
}

afterEach(() => {
  setEra("2026");
  setLocale("en");
});

function keysDeep(o: unknown, p = ""): string[] {
  if (o == null || typeof o !== "object" || Array.isArray(o)) return [p];
  return Object.entries(o).flatMap(([k, v]) => keysDeep(v, `${p}.${k}`));
}

describe("content", () => {
  it("every era × locale builds playable missions", () => {
    for (const e of ERAS) {
      for (const l of ["en", "ja"] as const) {
        const c = buildContent(l, e);
        expect(c.missions).toHaveLength(6);
        for (const m of c.missions) {
          expect(m.hosts[m.start], `${e}/${l}/${m.code}`).toBeDefined();
          expect(m.objectives.length).toBeGreaterThan(0);
          for (const n of m.net.nodes) expect(n.id).not.toBe("");
        }
        expect(c.toasts.length).toBeGreaterThan(3);
        expect(c.qtes.length).toBeGreaterThanOrEqual(5);
      }
    }
  });

  it("en and ja catalogs have the same keys", () => {
    expect(keysDeep(ja).sort()).toEqual(keysDeep(en).sort());
  });

  it("era packs have the same keys in both languages", () => {
    for (const e of ERAS) expect(Object.keys(eraPack("ja", e)).sort()).toEqual(Object.keys(eraPack("en", e)).sort());
  });
});

describe("M0 ghost boot", () => {
  it("unseals with the leave-days passphrase", async () => {
    const { g, modals, step } = setup(0);
    g.submit("cat note_to_self.txt");
    g.submit("unlock 18days");
    await step(3500);
    expect(modals.at(-1)).toBe("M0 CLEAR");
  });

  it("a wrong passphrase adds trace", () => {
    const { g } = setup(0);
    g.submit("unlock 20days");
    expect(g.heat).toBeGreaterThanOrEqual(10);
  });
});

describe("M1 no direct route", () => {
  it("hosts are unknown until scanned, the gateway refuses home lines", async () => {
    const { g, lines, step } = setup(1);
    g.submit("connect relay");
    expect(lines.at(-1)).toContain("no route");
    g.submit("scan");
    expect(g.objectivesDone).toContain("scan");
    g.submit("connect gateway");
    expect(lines.at(-1)).toContain("residential");
    g.submit("connect relay");
    await step(400);
    expect(g.objectivesDone).toContain("relay");
  });

  it("signature breach: likeness feedback, then the right word clears", async () => {
    const { g, lines, modals, step } = setup(1);
    g.submit("scan");
    g.submit("connect relay");
    await step(400);
    g.submit("connect gateway");
    expect(g.phase).toBe("breach");
    g.submit("STANDUP");
    expect(lines.at(-1)).toMatch(/likeness \d\/7/);
    g.submit("nonsense");
    expect(lines.at(-1)).toContain("isn't in the dump");
    g.submit("synergy");
    await step(2500);
    expect(modals.at(-1)).toBe("M1 CLEAR");
  });

  it("running out of tries locks you out", () => {
    const { g, step } = setup(1);
    g.submit("scan");
    g.submit("connect relay");
    return step(400).then(() => {
      g.submit("connect gateway");
      for (const w of ["ROADMAP", "BACKLOG", "STANDUP", "PIVOTED"]) g.submit(w);
      expect(g.phase).toBe("play");
      expect(g.heat).toBeGreaterThan(40);
    });
  });
});

describe("M2 legacy", () => {
  it("password from the cat, then get the invoice", async () => {
    const { g, modals, step } = setup(2);
    g.submit("cat handover/chat_export.txt");
    g.submit("connect legacy-01");
    g.submit("mochi2013");
    expect(g.objectivesDone).not.toContain("login");
    g.submit("connect legacy-01");
    g.submit("mochi2014");
    expect(g.objectivesDone).toContain("login");
    g.submit("get vendor_invoice.txt");
    await step(5000);
    expect(modals.at(-1)).toBe("M2 CLEAR");
  });
});

describe("M3 cover traffic", () => {
  it("survives 25s when mashing keys", async () => {
    const { g, modals, step } = setup(3);
    g.poke();
    for (let i = 0; i < 27 * 10; i++) {
      g.poke();
      await step(100);
    }
    await step(2500);
    expect(modals.at(-1)).toBe("M3 CLEAR");
  });

  it("gets traced when idle while the CEO looks", async () => {
    const { g, step } = setup(3);
    g.poke();
    await step(26000);
    expect(g.fails).toBe(1);
  });
});

describe("M4 the product", () => {
  it("ps → grep → kill clears in every era", async () => {
    for (const e of ERAS) {
      setEra(e);
      const { g, modals, step } = setup(4);
      g.submit("ps");
      g.submit("grep haruki product.log");
      g.submit("kill 666");
      await step(2500);
      expect(modals.at(-1), e).toBe("M4 CLEAR");
    }
  });

  it("killing payroll gets you traced", async () => {
    const { g, modals, step } = setup(4);
    g.submit("kill 777");
    await step(1600);
    expect(g.fails).toBe(1);
    expect(modals.at(-1)).toBe("TRACED");
  });
});

describe("M5 broadcast", () => {
  it("answering every countermeasure ends on GHOST", async () => {
    const { g, modals, step } = setup(5);
    g.submit("broadcast --all-hands");
    for (let i = 0; i < 400; i++) {
      const q = g.currentQte;
      if (q) g.submit(q.want);
      await step(50);
    }
    await step(4000);
    expect(g.lastEnding).toBe("legend");
    expect(modals.at(-1)).toBe("GHOST");
  });
});

describe("QTE timers", () => {
  it("an answered QTE's timeout does not cancel the next one", async () => {
    const { g, step } = setup(5);
    g.submit("broadcast --all-hands");
    const answered: string[] = [];
    // answer each QTE only after most of its window has passed, so old timers overlap new QTEs
    for (let i = 0; i < 800 && !g.lastEnding; i++) {
      const q = g.currentQte;
      if (q && (q as { deadline?: number }).deadline !== undefined && (q as unknown as { deadline: number }).deadline - g.time < 1500) {
        answered.push(q.want);
        g.submit(q.want);
      }
      await step(50);
    }
    await step(4000);
    expect(answered).toHaveLength(5);
    expect(g.lastEnding).toBe("legend");
  });
});

describe("misc", () => {
  it("tab completion completes commands, files and visible hosts", () => {
    const { g } = setup(0);
    expect(g.complete("unl").value).toBe("unlock ");
    expect(g.complete("cat no").value).toBe("cat note_to_self.txt ");
  });

  it("exit at home offers the free ending", () => {
    const { g, modals } = setup(0);
    g.submit("exit");
    expect(modals.at(-1)).toBe("Log off for the night?");
    g.modalAction("quit-yes");
    expect(g.lastEnding).toBe("free");
  });

  it("japanese locale switches content at the next mission", () => {
    setLocale("ja");
    const { g, modals } = setup(0);
    g.submit("exit");
    expect(modals.at(-1)).toBe("今夜はもう寝る？");
    expect(g.mission.brief[0]).toContain("金曜");
  });
});

/** poke at private run state for edge cases */
const runOf = (g: Game) => (g as unknown as { run: { heat: number } }).run;

describe("review regressions", () => {
  it("a fatal last breach guess counts one failure, not two", async () => {
    const { g, modals, step } = setup(1);
    g.submit("scan");
    g.submit("connect relay");
    await step(400);
    g.submit("connect gateway");
    for (const w of ["ROADMAP", "BACKLOG", "STANDUP"]) g.submit(w);
    runOf(g).heat = 95;
    g.submit("PIVOTED");
    await step(1600);
    expect(g.fails).toBe(1);
    expect(modals.filter((m) => m === "TRACED")).toHaveLength(1);
  });

  it("you can't log off between the last objective and the clear", async () => {
    const { g, modals, step } = setup(4);
    g.submit("kill 666");
    g.submit("exit");
    if (modals.at(-1) === "Log off for the night?") g.modalAction("quit-yes");
    await step(2500);
    expect(g.lastEnding).toBeNull();
    expect(modals.at(-1)).toBe("M4 CLEAR");
  });

  it("the world holds still under the quit prompt", async () => {
    const { g, step } = setup(2);
    const h = g.heat;
    g.submit("exit");
    g.submit("exit");
    await step(20000);
    expect(g.heat).toBe(h);
    g.modalAction("quit-no");
    await step(2000);
    expect(g.heat).toBeGreaterThan(h);
  });

  it("nothing can trace you between the last objective and the clear", async () => {
    const { g, modals, step } = setup(4);
    g.submit("kill 666");
    g.submit("kill 777");
    await step(2500);
    expect(g.fails).toBe(0);
    expect(modals.at(-1)).toBe("M4 CLEAR");
  });

  it("a connect that lands after TRACED does nothing", async () => {
    const { g, lines, step } = setup(1);
    g.submit("scan");
    runOf(g).heat = 99.99;
    g.submit("connect relay");
    await step(400);
    expect(g.phase).toBe("over");
    expect(lines.some((l) => l.startsWith("Welcome to relay"))).toBe(false);
  });

  it("typer starts a clean line on retry", async () => {
    const { g, lines, step } = setup(3);
    g.poke();
    g.poke();
    await step(26000);
    expect(lines.length).toBeGreaterThan(0);
    g.modalAction("retry");
    g.poke();
    g.poke();
    const buf = (g as unknown as { lineBuf: string }).lineBuf;
    expect(g.content.fakeTraffic.startsWith(buf)).toBe(true);
  });

  it("objectives need a real file", async () => {
    const m0 = setup(0);
    m0.g.submit("cat notes");
    expect(m0.g.objectivesDone).not.toContain("read");
    m0.g.submit("cat ./note_to_self.txt");
    expect(m0.g.objectivesDone).toContain("read");
    const m2 = setup(2);
    m2.g.submit("cat handover");
    expect(m2.g.objectivesDone).not.toContain("read");
    m2.g.submit("connect legacy-01");
    m2.g.submit("mochi2014");
    m2.g.submit("get no_such_invoice.txt");
    await m2.step(3000);
    expect(m2.modals.at(-1)).not.toBe("M2 CLEAR");
  });

  it("paths: ./, /home/ghost and ls <dir>", () => {
    const { g, lines } = setup(0);
    g.submit("cat /home/ghost/note_to_self.txt");
    expect(lines.at(-1)).not.toContain("no such file");
    const m2 = setup(2);
    m2.g.submit("ls handover");
    expect(m2.lines.at(-1)).toContain("chat_export.txt");
  });

  it("an empty line backs out of the password prompt for free", () => {
    const { g } = setup(2);
    g.submit("connect legacy-01");
    expect(g.phase).toBe("password");
    const h = g.heat;
    g.submit("");
    expect(g.phase).toBe("play");
    expect(g.heat).toBeLessThan(h + 1);
  });

  it("a command typed while busy runs once the line frees up", async () => {
    const { g, step } = setup(1);
    g.submit("scan");
    g.submit("connect relay");
    g.submit("connect gateway");
    await step(600);
    expect(g.phase).toBe("breach");
  });

  it("the QTE bar follows game time", async () => {
    const { g, step } = setup(5);
    g.submit("broadcast --all-hands");
    for (let i = 0; i < 200 && !g.currentQte; i++) await step(50);
    const a = g.qteLeft;
    await step(1000);
    expect(a).toBeGreaterThan(g.qteLeft);
    expect(g.qteLeft).toBeGreaterThan(0);
  });

  it("CEO lines come from the mission's era", () => {
    setEra("1999");
    const { g } = setup(3);
    setEra("2026");
    expect(g.content.bossBad).toEqual(eraPack("en", "1999").bossBad);
  });
});

describe("predictive input", () => {
  it("suggests commands, files, hosts and pids", async () => {
    const { g, step } = setup(0);
    expect(g.suggest("unl").ghost).toBe("ock");
    expect(g.suggest("cat no").options).toContain("cat note_to_self.txt");
    expect(g.suggest("").options).toEqual([]);
    const m1 = setup(1);
    m1.g.submit("scan");
    expect(m1.g.suggest("connect re").ghost).toBe("lay");
    const m4 = setup(4);
    expect(m4.g.suggest("kill 6").options).toContain("kill 666");
    await step(0);
  });

  it("history wins over the static pool, newest first", () => {
    const { g } = setup(0);
    g.submit("cat note_to_self.txt");
    g.submit("cat .bash_history");
    expect(g.suggest("cat ").options[0]).toBe("cat .bash_history");
    expect(g.suggest("cat n").ghost).toBe("ote_to_self.txt");
  });
});
