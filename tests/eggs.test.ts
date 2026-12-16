import { afterEach, describe, expect, it } from "vitest";
import { EGG_IDS, type EggId, eggText } from "../src/game/eggs";
import { setEra } from "../src/game/era";
import { Game } from "../src/game/game";
import { setLocale } from "../src/i18n";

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
  const secrets: EggId[] = [];
  g.on("line", ({ line }) => lines.push(line.text));
  g.on("lineUpdate", ({ text }) => lines.push(text));
  g.on("secret", ({ id }) => secrets.push(id));
  g.newGame(mission);
  const step = (ms: number) => {
    for (let t = 0; t < ms; t += 50) g.update(50);
  };
  return { g, lines, secrets, step };
}

afterEach(() => {
  setEra("2026");
  setLocale("en");
});

/** typed at the shell → the secret it unlocks */
const TYPED: [string, EggId][] = [
  ["make love", "make-love"],
  ["apt-get moo", "moo"],
  ["aptitude moo -vvvvv", "aptitude"],
  ["sl", "sl"],
  ["cowsay moo", "cowsay"],
  ["xyzzy", "xyzzy"],
  ["import this", "zen"],
  ["from __future__ import braces", "braces"],
  ["import antigravity", "antigravity"],
  ["sudo make me a sandwich", "sandwich"],
  [":wq", "vim-reflex"],
  [":help 42", "vim-help"],
  ["vim", "vim"],
  ["emacs", "emacs"],
  ["nano", "nano"],
  ["dig example.com", "dns"],
  ["ping 10.0.0.1", "ping"],
  ["git status", "git"],
  ["git blame", "blame"],
  ["git push --force", "force-push"],
  ["chmod 777 /", "chmod"],
  [":(){ :|:& };:", "fork-bomb"],
  ["cal 9 1752", "cal-1752"],
  ["date -d @2147483648", "y2038"],
  ["y2k", "y2k"],
  ["yes", "yes"],
  ["curl -X BREW localhost", "teapot"],
  ["hello world", "hello"],
  ["42", "answer"],
  ["hack the planet", "hack"],
  ["cat /etc/passwd", "passwd"],
  ["please", "please"],
  ["su", "su"],
  ["uname -a", "uname"],
  ["fastfetch", "neofetch"],
  ["cmatrix", "matrix"],
  ["man ls", "man"],
  ["npm install", "npm"],
  ["docker run hello", "docker"],
  ["kubectl get pods", "kubectl"],
  ["ask ai", "ai"],
  ["alias", "alias"],
  ["reboot", "reboot"],
  ["history -c", "history-c"],
  ["tabs", "tabs"],
  ["sudo rm -rf /", "rm-root"],
  ["rm -rf node_modules", "node-modules"],
  ["fortune", "fortune"],
  ["nmap", "nmap"],
  ["connect 1337.1337.1337.1337", "1337"],
  ["hcf", "hcf"],
];
/** unlocked by the UI, outside the shell (pet-cat: click the cat in the 3D room) */
const OUTSIDE: EggId[] = ["hunter2", "luggage", "insult", "konami", "devtools", "memory-edit", "dev-mode", "afk", "debug", "pet-cat"];

describe("secrets", () => {
  it("every secret has a way in, and none is listed twice", () => {
    expect(new Set(EGG_IDS).size).toBe(EGG_IDS.length);
    expect(new Set([...TYPED.map(([, id]) => id), ...OUTSIDE])).toEqual(new Set(EGG_IDS));
  });

  it.each(TYPED)("%s unlocks %s instead of 'command not found'", (line, id) => {
    const { g, lines, secrets, step } = setup();
    expect(g.phase).toBe("play");
    g.submit(line);
    step(2000);
    expect(secrets).toContain(id);
    expect(lines.join("\n")).not.toMatch(/command not found \(try help\)/);
  });

  it("counts a secret once, across runs", () => {
    const { g, secrets } = setup();
    g.submit("xyzzy");
    g.submit("xyzzy");
    g.newGame(0);
    g.submit("plugh");
    expect(secrets).toEqual(["xyzzy"]);
    expect(g.found.has("xyzzy")).toBe(true);
  });

  it("please lowers the trace only the first time", () => {
    const { g } = setup();
    g.tamper(50);
    g.submit("please");
    g.submit("please");
    g.submit("please");
    expect(g.heat).toBeCloseTo(49, 0);
  });

  it("help hints that it isn't the whole story", () => {
    const { g, lines } = setup();
    g.submit("help");
    expect(lines.at(-1)).toBe("(not everything is in help.)");
  });

  it("aptitude gets more annoyed with every -v", () => {
    const { g, lines } = setup();
    const t = eggText("en").aptitude;
    g.submit("aptitude moo");
    expect(lines).toContain(t[0]);
    g.submit("aptitude moo -v -v");
    expect(lines).toContain(t[2]);
    g.submit("aptitude moo -vvvvvvvvvvv");
    expect(lines).toContain(t.at(-1));
  });

  it("answers by era: left-pad in 2016, docker doesn't exist in 1999, BSD make in 1999", () => {
    setEra("2016");
    let s = setup();
    s.g.submit("npm install");
    expect(s.lines.join("\n")).toContain("left-pad");
    setEra("1999");
    s = setup();
    s.g.submit("docker ps");
    s.g.submit("make love");
    const out = s.lines.join("\n");
    expect(out).toContain("docker: command not found (ask again");
    expect(out).toContain("Not war?");
    expect(s.secrets).not.toContain("docker");
  });

  it("cal 9 1752 skips eleven days", () => {
    const { g, lines } = setup();
    g.submit("cal 9 1752");
    expect(lines).toContain("       1  2 14 15 16");
  });

  it("the train leaves the screen", () => {
    const { g, lines, step } = setup();
    g.submit("sl");
    step(3000);
    expect(lines.slice(-10).every((l) => l === "")).toBe(true);
  });

  it("a wrong password gets insulted, hunter2 gets starred, and it still doesn't get in", () => {
    const { g, lines, secrets } = setup(2);
    g.submit("connect legacy-01");
    expect(g.phase).toBe("password");
    g.submit("hunter2");
    expect(secrets).toEqual(expect.arrayContaining(["insult", "hunter2"]));
    expect(lines).toContain(eggText("en").hunter2);
    expect(lines).toContain("Permission denied.");
    g.submit("connect legacy-01");
    g.submit("123456");
    expect(secrets).toContain("luggage");
  });

  it("konami takes 30 off the trace once per mission", () => {
    const { g } = setup();
    g.tamper(60);
    g.konami();
    expect(g.heat).toBe(30);
    g.konami();
    expect(g.heat).toBe(30);
  });

  it("editing the trace from DevTools shows up in the ending", () => {
    const { g, secrets } = setup();
    const bodies: string[] = [];
    g.on("modal", (m) => m && bodies.push(m.body));
    expect(g.tamper(0)).toBe(true);
    expect(secrets).toContain("memory-edit");
    g.submit("exit");
    g.modalAction("quit-yes");
    expect(bodies.at(-1)).toContain(eggText("en").tampered);
  });

  it("the jokes work in Japanese too", () => {
    setLocale("ja");
    const { g, lines } = setup();
    g.submit("dig");
    expect(lines).toContain("DNS だった。");
  });
});
