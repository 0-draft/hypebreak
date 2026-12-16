/**
 * C6's rules, kept apart from the scene so they can be tested: which answer moves the interview on, which one
 * is a miss, and what the shell should list instead when the argument isn't something the player has.
 */

export type Qid = "night" | "gate" | "badge" | "key" | "rifle";
export const ORDER: readonly Qid[] = ["night", "gate", "badge", "key", "rifle"];
export const THINGS = ["night", "car", "gate", "tower", "haruki", "badge", "offboarding", "key", "nightowl", "window", "sniper", "broadcast"] as const;
export const EVIDENCE = ["bullet", "dashcam", "roster"] as const;
export const COMMANDS = ["deny", "explain", "show", "grep", "confess", "ls", "help", "clear", "whoami", "sudo"] as const;

interface Accept {
  deny?: boolean;
  explain?: readonly string[];
  show?: readonly string[];
}
const ACCEPT: Record<Qid, Accept> = {
  night: { explain: ["night", "car"], show: ["dashcam"] },
  gate: { deny: true, explain: ["gate", "tower"] },
  badge: { explain: ["haruki", "badge", "offboarding"], show: ["roster"] },
  key: { explain: ["key", "nightowl", "haruki"] },
  rifle: { explain: ["window", "sniper", "night"], show: ["bullet"] },
};

export type Verdict = "ok" | "miss" | "locked" | "things" | "evidence";

/**
 * `found`: the player has grepped the key's name out of their history. Until then the key question can't be
 * explained, only told apart from a miss: "locked" says what to do instead of costing a guess.
 */
export function judge(q: Qid, kind: "deny" | "explain" | "show", arg: string, found: boolean): Verdict {
  const acc = ACCEPT[q];
  if (kind === "explain" && !(THINGS as readonly string[]).includes(arg)) return "things";
  if (kind === "show" && !(EVIDENCE as readonly string[]).includes(arg)) return "evidence";
  if (q === "key" && kind === "explain" && !found && (acc.explain ?? []).includes(arg)) return "locked";
  const ok = kind === "deny" ? !!acc.deny : kind === "explain" ? (acc.explain ?? []).includes(arg) : (acc.show ?? []).includes(arg);
  return ok ? "ok" : "miss";
}

/** lines of `history` that contain `word` (case-insensitive); empty for an empty word */
export function grep(history: readonly string[], word: string): string[] {
  const w = word.trim().toLowerCase();
  return w ? history.filter((h) => h.toLowerCase().includes(w)) : [];
}

/** grepping for the key's name (or enough of it) is what unlocks the key question */
export function findsKey(word: string, hits: readonly string[]): boolean {
  const w = word.trim().toLowerCase();
  return w.length >= 4 && "nightowl".includes(w) && hits.length > 0;
}
