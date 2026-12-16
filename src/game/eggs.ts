import type { Locale } from "../i18n";
import type { EraId } from "./era";
import type { Sfx } from "./game";
import type { LineStyle } from "./types";

/*
 * Hidden commands. None of them are in `help`; engineers find them by typing what their fingers
 * already know. Each one is a "secret" the UI counts across runs. All jokes, no real technique.
 */

export interface EggApi {
  out(text: string, style?: LineStyle): number;
  set(id: number, text: string): void;
  heat(n: number): void;
  glitch(): void;
  shake(): void;
  sfx(s: Sfx): void;
  after(ms: number, fn: () => void): void;
  /** true the first time this secret is found */
  find(id: EggId): boolean;
  rng(): number;
  era: EraId;
  locale: Locale;
  host: string;
  product: string;
  phrase: string;
}

/** every secret, in the order the progress boxes are drawn */
export const EGG_IDS = [
  "make-love", "moo", "sl", "cowsay", "xyzzy", "zen", "braces", "sandwich", "vim-reflex", "vim", "emacs", "nano",
  "dns", "ping", "git", "blame", "force-push", "chmod", "fork-bomb", "cal-1752", "y2038", "y2k", "yes", "teapot",
  "hello", "answer", "hack", "passwd", "please", "su", "uname", "neofetch", "matrix", "man", "npm", "docker", "kubectl",
  "ai", "alias", "reboot", "history-c", "tabs", "rm-root", "node-modules", "fortune", "hunter2", "luggage", "konami",
  "devtools", "memory-edit", "dev-mode", "afk", "aptitude", "insult", "vim-help", "antigravity", "nmap", "1337", "hcf",
  "debug", "pet-cat",
] as const;
export type EggId = (typeof EGG_IDS)[number];

const T = {
  en: {
    makeLove: ["make: *** No rule to make target 'love'.  Stop.", "(not war?)"],
    moo: '..."Have you mooed today?"...',
    xyzzy: "Nothing happens.",
    zenTitle: (vendor: string) => `The Zen of Hype, by ${vendor}`,
    zen: [
      "Shipped is better than correct.",
      "A demo is better than a test.",
      "Explicit costs are better than hidden ones, so hide them.",
      "Errors should never pass silently. Unless someone is watching the dashboard.",
      "In the face of ambiguity, refuse the temptation to read the docs.",
      "There should be one-- and preferably only one --vendor.",
      "Now is better than never. Although never is often better than *right* now.",
      "If the implementation is hard to explain, it's a platform.",
      "If the implementation is easy to explain, it's an engineer. Replace them.",
    ],
    braces: "SyntaxError: not a chance",
    sandwich: "What? Make it yourself.",
    sudoSandwich: "Okay.",
    vimReflex: "you're not in vim. that was muscle memory.",
    emacs: [
      "I am the psychotherapist.  Please, describe your problems.  Each time",
      "you are finished talking, type RET twice.",
      "",
      "(you typed emacs on purpose? that's the first problem.)",
    ],
    nano: "nano? in this economy?",
    dns: ["It's not DNS.", "There's no way it's DNS.", "It was DNS."],
    pingTail: (host: string) => `--- ${host} ping statistics ---\n3 packets transmitted, 3 received, 0% packet loss, 100% job loss`,
    git: "fatal: not a git repository (or any of the parent directories): .git",
    gitCommit: "nothing to commit, working tree clean (unlike your conscience)",
    blame: (who: string) => `^0000000 (${who} 2026-03-31 09:00:00) every single line`,
    blameWho: "the AI",
    forcePush: ["+ 3f2c1a0...0000000 main -> main (forced update)", "three weeks of someone's work just vanished. it was the bot's. nobody will notice."],
    chmod: "chmod: changed mode to 777. that's how they got in the first time. (it was you.)",
    forkBombEnd: ["-bash: fork: retry: Resource temporarily unavailable", "ulimit saved you. barely. trace noticed the load spike."],
    cal: "(eleven days just skipped. even the calendar had a migration.)",
    y2038: "Fri Dec 13 20:45:52 UTC 1901",
    y2038Note: "(one second after 03:14:07 UTC, 2038-01-19, 32 bits run out. see you in 1901.)",
    y2k: [
      "1999-12-31 23:59:59 → 2000-01-01 00:00:00",
      "nothing happened.",
      "because a lot of people worked very hard so that nothing would happen.",
      "nobody thanked them. then they got replaced.",
    ],
    teapot: ["HTTP/1.1 418 I'm a teapot", "(RFC 2324. it refuses to brew coffee. respect it.)"],
    hello: "Hello, World! (your first program. still your best one.)",
    answer: "Yes. But what was the question?",
    hackPlanet: "HACK THE PLANET!",
    hack: "hack: this isn't a movie. there's no 3D file system. (try scan)",
    passwd: [
      "root:x:0:0:the AI runs as root now:/root:/bin/hype",
      "ceo:x:1000:1000:never logs in, reads dashboards:/home/ceo:/usr/bin/kpi",
      "pm:x:1001:1001:has a quick question:/home/pm:/usr/bin/meeting",
      "ghost:x:1002:1002:laid off by email:/home/ghost:/bin/revenge",
    ],
    sudoBang: "nice try. history doesn't give you root either.",
    please: "politeness won't get you root. but it helps. trace −1.",
    su: ["Password:", "su: Authentication failure", "(it was never going to be that easy.)"],
    uname: {
      "1999": "Linux ghost 2.2.13 #1 Mon Nov 8 1999 i686 unknown",
      "2008": "Linux ghost 2.6.24-19-generic #1 SMP i686 GNU/Linux",
      "2016": "Linux ghost 4.4.0-31-generic #50-Ubuntu SMP x86_64 GNU/Linux",
      "2026": "Linux ghost 6.18.0 #1 SMP aarch64 GNU/Linux (in a container, in a VM, in someone else's datacenter)",
    } as Record<EraId, string>,
    fetch: (era: EraId) => [
      "ghost@ghost",
      "-----------",
      "OS: GhostOS (unemployed edition)",
      `Era: ${era}`,
      "Uptime: since the email",
      "Shell: revenge 1.0",
      "Packages: 0 (they took the license)",
      "Memory: everything. you remember everything.",
    ],
    tooEarly: (cmd: string) => `${cmd}: command not found (ask again in a few years)`,
    matrix: "wake up, ghost…",
    man: (x: string) => `No manual entry for ${x}\n(they replaced the tech writer first.)`,
    npm: {
      "1999": "npm: command not found (that's a decade away. you have CPAN.)",
      "2008": "npm: command not found (two more years. hang in there.)",
      "2016": "npm ERR! 404 'left-pad' is not in the npm registry.\nnpm ERR! (eleven lines of code just broke half the internet.)",
      "2026": "added 1,337 packages, and audited 1,338 packages in 42s\n\n207 vulnerabilities (12 low, 88 moderate, 100 high, 7 critical)\n\nrun `npm fund` for details",
    } as Record<EraId, string>,
    docker: "it works on my machine. so we shipped my machine.",
    kubectl: "error: You must be logged in to the server (Unauthorized)\n(400 lines of YAML later, it still says Unauthorized.)",
    ai: (product: string, phrase: string) => `${product}: "${phrase}"\n(you asked it a real question. that was the answer.)`,
    alias: [
      "alias please='sudo'",
      "alias yolo='git push --force'",
      "alias fix='git commit -m \"fix\"'",
      "alias standup='echo \"no blockers\"'",
      "alias ai='echo \"great question!\"'",
    ],
    reboot: ["Broadcast message from ghost@ghost:", "The system is going down for reboot NOW!", "…just kidding. you'd lose your session. and your nerve."],
    historyC: "history cleared. the logs on their side, however, remember. trace +2.",
    tabs: "spaces. obviously. we will not be taking questions.",
    hunter2: "all I see is *******",
    luggage: "that's the same combination the CEO has on his luggage.",
    konami: "↑↑↓↓←→←→BA: +30 lives. (trace −30. once. cheater.)",
    aptitude: [
      "There are no Easter Eggs in this program.",
      "There really are no Easter Eggs in this program.",
      "Didn't I already tell you that there are no Easter Eggs in this program?",
      "Stop it!",
      "Okay, okay, if I give you an Easter Egg, will you go away?",
      "All right, you win.",
      "What is it? It's an elephant being eaten by a snake, of course.",
      "Go away, I'm trying to think.",
    ],
    insults: [
      "Wrong!  You cheating scum!",
      "Where did you learn to type?",
      "My pet ferret can type better than you!",
      "Just what do you think you're doing Dave?",
      "I've seen penguins that can type better than that.",
      "Have you considered trying to match wits with a rutabaga?",
    ],
    vimHelp: {
      "42": "What is the meaning of life, the universe and everything?  42.",
      "holy-grail": "You found it, Arthur!",
      "Ni!": "Do you demand a shrubbery?",
      smile: "oooo$$$$$$$$$$$$oooo  (a smile. vim is happy to see you.)",
    } as Record<string, string>,
    antigravity: "(a browser tab would open to a comic about flying with Python. but you're offline. and grounded.)",
    nmap: ["$t4rt!ng nm4p ( f!ct!0n4l )", "4ll h0$t$ 4r3 f4k3. u$3 `scan`, !t'$ th3 $4m3 bu7 l3g4l h3r3."],
    leet: ["Cheater's Stash @ 1337.1337.1337.1337", "nothing here but a note: \"if you typed this from memory, you've played too many hacker games.\""],
    hcf: ["HCF: HALT AND CATCH FIRE", "the CPU is on fire. metaphorically. trace +5."],
    debug: "debug mode: on. nothing changes. (this is what the vendor's dashboard does all day.)",
    devMode: "You are now a developer!",
    tampered: "* the trace was edited from DevTools. we saw that.",
    devtools: [
      "you opened DevTools. of course you did.",
      "try: ghost.help()",
    ],
    ghostHelp: "ghost.whoami()   ghost.hire()   ghost.trace(n)   ghost.secrets()",
    hire: "we don't hire anymore. we have a platform for that. (but you clearly read the source. respect.)",
    secret: (n: number, total: number) => `SECRET ${n}/${total}`,
  },
  ja: {
    makeLove: ["make: *** No rule to make target 'love'.  Stop.", "(戦争じゃなくて?)"],
    moo: '..."Have you mooed today?"...',
    xyzzy: "何も起こらない。",
    zenTitle: (vendor: string) => `The Zen of Hype (${vendor} 著)`,
    zen: [
      "正しさより、出荷済み。",
      "テストより、デモ。",
      "明示的なコストは隠れたコストに勝る。だから隠せ。",
      "エラーを黙って通すべからず。ただし誰かがダッシュボードを見ているときに限る。",
      "曖昧なときは、ドキュメントを読む誘惑を断て。",
      "ベンダーは一つ、できればただ一つであるべし。",
      "やらないより、今やれ。ただし「今すぐ」より「やらない」が勝つことも多い。",
      "実装を説明しにくいなら、それはプラットフォームだ。",
      "実装を説明しやすいなら、それはエンジニアだ。置き換えよ。",
    ],
    braces: "SyntaxError: not a chance",
    sandwich: "は? 自分で作れ。",
    sudoSandwich: "かしこまりました。",
    vimReflex: "ここは vim じゃない。指が勝手に打っただけだ。",
    emacs: [
      "I am the psychotherapist.  Please, describe your problems.  Each time",
      "you are finished talking, type RET twice.",
      "",
      "(わざわざ emacs を打った? 悩みはまずそこだ。)",
    ],
    nano: "nano? このご時世に?",
    dns: ["DNS じゃない。", "DNS のはずがない。", "DNS だった。"],
    pingTail: (host: string) => `--- ${host} ping statistics ---\n3 packets transmitted, 3 received, 0% packet loss, 100% job loss`,
    git: "fatal: not a git repository (or any of the parent directories): .git",
    gitCommit: "nothing to commit, working tree clean (あなたの良心と違って)",
    blame: (who: string) => `^0000000 (${who} 2026-03-31 09:00:00) 全行`,
    blameWho: "AI",
    forcePush: ["+ 3f2c1a0...0000000 main -> main (forced update)", "誰かの3週間分の作業が消えた。ボットのだ。誰も気づかない。"],
    chmod: "chmod: 777 にした。最初に入られたのもこれだった。(犯人はあなただ。)",
    forkBombEnd: ["-bash: fork: retry: Resource temporarily unavailable", "ulimit に救われた。ギリギリで。負荷の跳ねは TRACE に見られた。"],
    cal: "(11日まるごと飛んだ。カレンダーにも移行作業があった。)",
    y2038: "Fri Dec 13 20:45:52 UTC 1901",
    y2038Note: "(2038-01-19 03:14:07 UTC の1秒後、32bit が尽きる。1901年でまた会おう。)",
    y2k: [
      "1999-12-31 23:59:59 → 2000-01-01 00:00:00",
      "何も起きなかった。",
      "何も起きないように、大勢が死ぬほど働いたからだ。",
      "誰も感謝しなかった。そして彼らは置き換えられた。",
    ],
    teapot: ["HTTP/1.1 418 I'm a teapot", "(RFC 2324。ティーポットはコーヒーを淹れない。尊重しろ。)"],
    hello: "Hello, World! (最初のプログラム。今でも一番の出来。)",
    answer: "そうだ。で、質問は何だった?",
    hackPlanet: "HACK THE PLANET!",
    hack: "hack: 映画じゃない。3D のファイルシステムも出てこない。(scan を試せ)",
    passwd: [
      "root:x:0:0:今は AI が root で動いている:/root:/bin/hype",
      "ceo:x:1000:1000:ログインはしない、ダッシュボードは見る:/home/ceo:/usr/bin/kpi",
      "pm:x:1001:1001:ちょっといいですか:/home/pm:/usr/bin/meeting",
      "ghost:x:1002:1002:メール一通で解雇:/home/ghost:/bin/revenge",
    ],
    sudoBang: "残念。履歴をなぞっても root にはなれない。",
    please: "丁寧に頼んでも root はもらえない。でも少しは効く。TRACE −1。",
    su: ["Password:", "su: Authentication failure", "(そんなに簡単なわけがない。)"],
    uname: {
      "1999": "Linux ghost 2.2.13 #1 Mon Nov 8 1999 i686 unknown",
      "2008": "Linux ghost 2.6.24-19-generic #1 SMP i686 GNU/Linux",
      "2016": "Linux ghost 4.4.0-31-generic #50-Ubuntu SMP x86_64 GNU/Linux",
      "2026": "Linux ghost 6.18.0 #1 SMP aarch64 GNU/Linux (コンテナの中の、VM の中の、他人のデータセンターの中)",
    } as Record<EraId, string>,
    fetch: (era: EraId) => [
      "ghost@ghost",
      "-----------",
      "OS: GhostOS (無職エディション)",
      `Era: ${era}`,
      "Uptime: あのメール以来",
      "Shell: revenge 1.0",
      "Packages: 0 (ライセンスは取り上げられた)",
      "Memory: 全部。あなたは全部覚えている。",
    ],
    tooEarly: (cmd: string) => `${cmd}: command not found (あと数年待て)`,
    matrix: "起きろ、ghost……",
    man: (x: string) => `No manual entry for ${x}\n(最初に置き換えられたのはテクニカルライターだった。)`,
    npm: {
      "1999": "npm: command not found (あと10年。今は CPAN で我慢しろ。)",
      "2008": "npm: command not found (あと2年。がんばれ。)",
      "2016": "npm ERR! 404 'left-pad' is not in the npm registry.\nnpm ERR! (11行のコードが消えて、インターネットの半分が壊れた。)",
      "2026": "added 1,337 packages, and audited 1,338 packages in 42s\n\n207 vulnerabilities (12 low, 88 moderate, 100 high, 7 critical)\n\nrun `npm fund` for details",
    } as Record<EraId, string>,
    docker: "自分のマシンでは動く。だから自分のマシンごと出荷した。",
    kubectl: "error: You must be logged in to the server (Unauthorized)\n(YAML を400行書いたあとも、まだ Unauthorized。)",
    ai: (product: string, phrase: string) => `${product}: 「${phrase}」\n(ちゃんとした質問をした。返ってきたのはそれだった。)`,
    alias: [
      "alias please='sudo'",
      "alias yolo='git push --force'",
      "alias fix='git commit -m \"fix\"'",
      "alias standup='echo \"ブロッカーなし\"'",
      "alias ai='echo \"いい質問ですね!\"'",
    ],
    reboot: ["Broadcast message from ghost@ghost:", "The system is going down for reboot NOW!", "……冗談だ。セッションが消える。度胸もな。"],
    historyC: "履歴は消した。ただし向こう側のログは覚えている。TRACE +2。",
    tabs: "スペース。当然だ。質問は受け付けない。",
    hunter2: "こっちには ******* としか見えないよ",
    luggage: "社長のスーツケースの番号と同じだ。",
    konami: "↑↑↓↓←→←→BA: 残機 +30。(TRACE −30。1回だけ。ずるいぞ。)",
    aptitude: [
      "There are no Easter Eggs in this program.",
      "There really are no Easter Eggs in this program.",
      "Didn't I already tell you that there are no Easter Eggs in this program?",
      "Stop it!",
      "Okay, okay, if I give you an Easter Egg, will you go away?",
      "All right, you win.",
      "What is it? It's an elephant being eaten by a snake, of course.",
      "Go away, I'm trying to think.",
    ],
    insults: [
      "Wrong!  You cheating scum!",
      "Where did you learn to type?",
      "My pet ferret can type better than you!",
      "Just what do you think you're doing Dave?",
      "I've seen penguins that can type better than that.",
      "Have you considered trying to match wits with a rutabaga?",
    ],
    vimHelp: {
      "42": "What is the meaning of life, the universe and everything?  42.",
      "holy-grail": "You found it, Arthur!",
      "Ni!": "Do you demand a shrubbery?",
      smile: "oooo$$$$$$$$$$$$oooo  (笑顔。vim は会えてうれしいらしい。)",
    } as Record<string, string>,
    antigravity: "(Python で空を飛ぶ漫画のタブが開くはずだった。でもオフラインだ。外出禁止中でもある。)",
    nmap: ["$t4rt!ng nm4p ( f!ct!0n4l )", "h0$t は全部 f4k3。`scan` を使え。中身は同じで、ここでは合法だ。"],
    leet: ["Cheater's Stash @ 1337.1337.1337.1337", "メモが1枚だけ: 「これを暗記で打ったなら、ハッカーゲームのやりすぎだ」"],
    hcf: ["HCF: HALT AND CATCH FIRE", "CPU が燃えている。比喩的に。TRACE +5。"],
    debug: "debug mode: on。何も変わらない。(ベンダーのダッシュボードは一日中これをやっている。)",
    devMode: "これでデベロッパーになりました!",
    tampered: "* TRACE が DevTools から書き換えられた。見てたぞ。",
    devtools: [
      "DevTools を開いたな。そりゃ開くよな。",
      "試しに: ghost.help()",
    ],
    ghostHelp: "ghost.whoami()   ghost.hire()   ghost.trace(n)   ghost.secrets()",
    hire: "うちはもう採用してない。プラットフォームがあるから。(でもソースを読んだのは分かる。敬意を表する。)",
    secret: (n: number, total: number) => `SECRET ${n}/${total}`,
  },
} satisfies Record<Locale, unknown>;
type Text = (typeof T)["en"];
// ja must mirror en
const _parity: Text = T.ja;
void _parity;

export function eggText(l: Locale): Text {
  return T[l];
}

const COW = [
  "                 (__)",
  "                 (oo)",
  "           /------\\/",
  "          / |    ||",
  "         *  /\\---/\\",
  "            ~~   ~~",
];

const TRAIN = [
  "      ====        ________                ___________",
  "  _D _|  |_______/        \\__I_I_____===__|_________|",
  "   |(_)---  |   H\\________/ |   |        =|___ ___|",
  "   /     |  |   H  |  |     |   |         ||_| |_||",
  "  |      |  |   H  |__--------------------| [___] |",
  "  | ________|___H__/__|_____/[][]~\\_______|       |",
  "  |/ |   |-----------I_____I [][] []  D   |=======|_",
  "__/ =| o |=-~~\\  /~~\\  /~~\\  /~~\\ ____Y___________|__",
  " |/-=|___|=    ||    ||    ||    |_____/~\\___/",
  "  \\_/      \\O=====O=====O=====O_/      \\_/",
];

const LOGO = ["   .-.   ", "  (o o)  ", "  | O \\  ", "   \\   \\ ", "    `~~~'"];

function cowsay(text: string): string[] {
  const t = text.slice(0, 60);
  return [` ${"_".repeat(t.length + 2)}`, `< ${t} >`, ` ${"-".repeat(t.length + 2)}`, "        \\   ^__^", "         \\  (oo)\\_______", "            (__)\\       )\\/\\", "                ||----w |", "                ||     ||"];
}

const CAL = ["   September 1752", "Su Mo Tu We Th Fr Sa", "       1  2 14 15 16", "17 18 19 20 21 22 23", "24 25 26 27 28 29 30"];

const tooEarly = (api: EggApi, cmd: string, from: EraId): boolean => {
  if (api.era >= from) return false;
  api.out(eggText(api.locale).tooEarly(cmd), "err");
  return true;
};

/** Runs a hidden command if `line` is one. Returns true when it was handled. */
export function tryEgg(api: EggApi, line: string, cmd: string, a: string[]): boolean {
  const t = eggText(api.locale);
  const rest = a.join(" ");
  const say = (lines: string | readonly string[] | undefined, style: LineStyle = "normal") => {
    if (lines == null) return;
    for (const l of typeof lines === "string" ? lines.split("\n") : lines) api.out(l, style);
  };
  const lower = line.toLowerCase();

  if (line === ":(){ :|:& };:" || line.replace(/\s+/g, "") === ":(){:|:&};:") {
    api.find("fork-bomb");
    api.shake();
    api.glitch();
    let n = 0;
    const flood = (): void => {
      api.out(":".repeat(8 + Math.floor(api.rng() * 60)), "err");
      if (++n < 14) api.after(40, flood);
      else {
        say(t.forkBombEnd, "err");
        api.heat(10);
      }
    };
    flood();
    return true;
  }
  const vh = /^:(?:h|help) (42|holy-grail)$/.exec(line)?.[1] ?? (line === ":Ni!" ? "Ni!" : line === ":smile" ? "smile" : null);
  if (vh) {
    api.find("vim-help");
    say(t.vimHelp[vh], "amber");
    return true;
  }
  if (/^(import antigravity|python3? -c ["']?import antigravity["']?)$/.test(line)) {
    api.find("antigravity");
    say(t.antigravity, "dim");
    return true;
  }
  if ((cmd === "connect" || cmd === "ssh") && a[0] === "1337.1337.1337.1337") {
    api.find("1337");
    say(t.leet[0], "inv");
    say(t.leet[1], "amber");
    return true;
  }
  if (/^:(q!?|wq!?|x)$/.test(line) || line === "ZZ") {
    api.find("vim-reflex");
    say(t.vimReflex, "dim");
    return true;
  }
  if (lower === "hello world" || lower === "hello, world" || lower === "hello") {
    api.find("hello");
    say(t.hello, "amber");
    return true;
  }
  if (line === "42") {
    api.find("answer");
    say(t.answer, "amber");
    return true;
  }
  if (lower === "hack the planet" || lower === "hack the planet!") {
    api.find("hack");
    say(t.hackPlanet, "inv");
    api.glitch();
    return true;
  }
  if (/^(import this|python3? -c ["']?import this["']?)$/.test(line)) {
    api.find("zen");
    say(t.zenTitle(api.product), "amber");
    api.out("");
    say(t.zen);
    return true;
  }
  if (/^(from __future__ import braces|python3? -c ["']?from __future__ import braces["']?)$/.test(line)) {
    api.find("braces");
    say(['  File "<stdin>", line 1', t.braces], "err");
    return true;
  }
  if (lower === "make me a sandwich") {
    api.find("sandwich");
    say(t.sandwich, "err");
    return true;
  }
  if (lower === "sudo make me a sandwich") {
    api.find("sandwich");
    say(t.sudoSandwich, "amber");
    return true;
  }

  switch (cmd) {
    case "make":
      if (rest !== "love") return false;
      api.find("make-love");
      // BSD make of the 90s answered back; GNU make just refuses
      if (api.era === "1999") say(["make: don't know how to make love. Stop.", "Not war?"], "err");
      else say(t.makeLove[0], "err");
      say(t.makeLove[1], "dim");
      return true;
    case "apt":
    case "apt-get":
      if (rest !== "moo") return false;
      api.find("moo");
      say(COW, "ascii");
      say(t.moo, "amber");
      return true;
    case "sl": {
      api.find("sl");
      const W = 56;
      const frame = (off: number) => TRAIN.map((l) => (off >= 0 ? " ".repeat(off) + l : l.slice(-off)));
      const ids = frame(W).map((l) => api.out(l, "ascii"));
      // as slow as the real one: you can't Ctrl+C it either
      for (let f = 1; f <= 18; f++) {
        api.after(f * 125, () => frame(W - f * 6).forEach((l, i) => api.set(ids[i] as number, l)));
      }
      api.after(19 * 125, () => ids.forEach((id) => api.set(id, "")));
      return true;
    }
    case "aptitude": {
      if (a[0] !== "moo") return false;
      api.find("aptitude");
      const v = a.slice(1).filter((x) => /^-v+$/.test(x)).reduce((n, x) => n + x.length - 1, 0);
      const i = Math.min(v, t.aptitude.length - 1);
      say(t.aptitude[i], i === 3 ? "err" : "normal");
      if (i === 5) say(["              ________", "         ____/        \\____", "    ____/                   \\______", "___/                                \\___"], "ascii");
      return true;
    }
    case "nmap":
      api.find("nmap");
      say(t.nmap, "amber");
      return true;
    case "hcf":
      api.find("hcf");
      say(t.hcf[0], "inv");
      say(t.hcf[1], "err");
      api.shake();
      api.glitch();
      api.heat(5);
      return true;
    case "cowsay":
      api.find("cowsay");
      say(cowsay(rest || api.phrase), "ascii");
      return true;
    case "xyzzy":
    case "plugh":
      api.find("xyzzy");
      say(t.xyzzy, "dim");
      return true;
    case "vim":
    case "vi":
      // the real command is handled by the engine; only count it
      api.find("vim");
      return false;
    case "emacs":
      api.find("emacs");
      say(t.emacs);
      return true;
    case "nano":
    case "pico":
      api.find("nano");
      say(t.nano, "dim");
      return true;
    case "dig":
    case "nslookup":
    case "host":
      api.find("dns");
      say(t.dns, "amber");
      return true;
    case "ping": {
      api.find("ping");
      const host = a.find((x) => !x.startsWith("-")) ?? "localhost";
      api.out(`PING ${host}: 56 data bytes`);
      for (let i = 0; i < 3; i++) {
        api.after(300 * (i + 1), () => api.out(`64 bytes from ${host}: icmp_seq=${i} ttl=64 time=${(api.rng() * 30 + 0.3).toFixed(3)} ms`));
      }
      api.after(1200, () => say(t.pingTail(host), "dim"));
      return true;
    }
    case "git":
      if (a[0] === "blame") {
        api.find("blame");
        say(t.blame(t.blameWho), "amber");
      } else if (a[0] === "push" && a.some((x) => x === "--force" || x === "-f")) {
        api.find("force-push");
        say(t.forcePush[0], "err");
        say(t.forcePush[1], "dim");
        api.heat(5);
        api.shake();
      } else if (a[0] === "commit") {
        api.find("git");
        say(t.gitCommit, "dim");
      } else {
        api.find("git");
        say(t.git, "err");
      }
      return true;
    case "chmod":
      if (!a.includes("777")) return false;
      api.find("chmod");
      say(t.chmod, "err");
      api.heat(3);
      return true;
    case "cal":
      if (rest !== "9 1752" && rest !== "sep 1752" && rest !== "september 1752") return false;
      api.find("cal-1752");
      say(CAL, "ascii");
      say(t.cal, "dim");
      return true;
    case "date":
      if (!/(@|-r )2147483648/.test(rest)) return false;
      api.find("y2038");
      say(t.y2038);
      say(t.y2038Note, "dim");
      return true;
    case "y2k":
      api.find("y2k");
      say(t.y2k[0] as string, "amber");
      say(t.y2k.slice(1));
      return true;
    case "yes": {
      api.find("yes");
      const word = rest || "y";
      for (let i = 0; i < 12; i++) api.out(word);
      api.out("^C", "dim");
      return true;
    }
    case "brew":
    case "418":
      api.find("teapot");
      say(t.teapot[0], "amber");
      say(t.teapot[1], "dim");
      return true;
    case "curl":
      if (!/-X\s*BREW/i.test(rest) && !/teapot|coffee/i.test(rest)) return false;
      api.find("teapot");
      say(t.teapot[0], "amber");
      say(t.teapot[1], "dim");
      return true;
    case "hack":
      api.find("hack");
      say(t.hack, "dim");
      return true;
    case "cat":
      if (rest !== "/etc/passwd") return false;
      api.find("passwd");
      say(t.passwd);
      return true;
    case "sudo":
      if (rest === "!!") {
        api.find("please");
        say(t.sudoBang, "err");
        return true;
      }
      if (rest === "su" || rest === "-i" || rest === "-s") {
        api.find("su");
        say(t.su, "err");
        api.heat(2);
        return true;
      }
      return false;
    case "please":
      say(t.please, "amber");
      // works once; after that it's just manners
      if (api.find("please")) api.heat(-1);
      return true;
    case "su":
      api.find("su");
      say(t.su, "err");
      api.heat(2);
      return true;
    case "uname":
      api.find("uname");
      say(a.includes("-a") ? t.uname[api.era] : "Linux");
      return true;
    case "neofetch":
    case "fastfetch":
    case "screenfetch":
      if (tooEarly(api, cmd, cmd === "screenfetch" ? "2016" : cmd === "neofetch" ? "2016" : "2026")) return true;
      api.find("neofetch");
      t.fetch(api.era).forEach((l, i) => api.out(`${(LOGO[i] ?? "").padEnd(12)}${l}`, i < 2 ? "amber" : "normal"));
      return true;
    case "cmatrix":
    case "matrix": {
      api.find("matrix");
      const glyph = "ｱｲｳｴｵｶｷｸｹｺ01ﾘﾙﾚﾛ0110";
      for (let i = 0; i < 8; i++) {
        let s = "";
        for (let k = 0; k < 48; k++) s += api.rng() < 0.4 ? (glyph[Math.floor(api.rng() * glyph.length)] as string) : " ";
        api.out(s, "ascii");
      }
      api.after(700, () => say(t.matrix, "amber"));
      return true;
    }
    case "man":
      api.find("man");
      say(t.man(a[0] ?? "man"), "dim");
      return true;
    case "npm":
    case "yarn":
    case "pnpm":
      api.find("npm");
      say(t.npm[api.era], api.era === "2026" ? "amber" : "err");
      return true;
    case "docker":
    case "podman":
      if (tooEarly(api, cmd, "2016")) return true;
      api.find("docker");
      say(t.docker, "amber");
      return true;
    case "kubectl":
    case "k9s":
      if (tooEarly(api, cmd, "2016")) return true;
      api.find("kubectl");
      say(t.kubectl, "err");
      return true;
    case "ai":
    case "ask":
    case "llm":
    case "chat":
      api.find("ai");
      say(t.ai(api.product, api.phrase), "amber");
      return true;
    case "alias":
      api.find("alias");
      say(t.alias, "dim");
      return true;
    case "reboot":
    case "shutdown":
    case "halt":
      api.find("reboot");
      say(t.reboot.slice(0, 2), "err");
      api.glitch();
      api.after(900, () => say(t.reboot[2] as string, "dim"));
      return true;
    case "history":
      if (a[0] !== "-c") return false;
      api.find("history-c");
      say(t.historyC, "dim");
      api.heat(2);
      return true;
    case "tabs":
    case "spaces":
      api.find("tabs");
      say(t.tabs, "amber");
      return true;
    case "fortune":
      api.find("fortune");
      return false;
    default:
      return false;
  }
}

/** typed at a password prompt instead of the real password */
export function passwordEgg(api: EggApi, raw: string): boolean {
  const t = eggText(api.locale);
  // sudo's `Defaults insults`, for every wrong guess
  api.find("insult");
  api.out(t.insults[Math.floor(api.rng() * t.insults.length)] as string, "dim");
  if (raw === "hunter2") {
    api.find("hunter2");
    api.out(t.hunter2, "amber");
    return true;
  }
  if (raw === "12345" || raw === "123456" || raw === "password") {
    api.find("luggage");
    api.out(t.luggage, "amber");
    return true;
  }
  return false;
}
