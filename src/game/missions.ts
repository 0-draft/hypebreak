import type { Locale } from "../i18n";
import { type EraId, eraPack } from "./era";
import type { Mission, Qte, Toast } from "./types";

/*
 * All game content, written per locale. Everything here is fiction: a made-up company,
 * made-up hosts and made-up tools. The "hacking" is puzzle solving with clues planted in
 * the world (handover notes, chat logs, a cat's birthday), not real technique.
 */

export interface Ending {
  title: string;
  text: string;
}
export type EndingId = "legend" | "pro" | "alive" | "free";

export interface Content {
  missions: Mission[];
  toasts: Toast[];
  qtes: Omit<Qte, "ms">[];
  endings: Record<EndingId, Ending>;
  fakeTraffic: string;
  bossBad: string[];
  bossOk: string[];
  ascii: { mochi: string; leaked: string };
  log(rng: () => number): string;
}

const ASCII_MOCHI = String.raw` /\_/\
( -.- )   < mochi (b. 2014)
 > ^ <
/  |  \
 (_|_)`;

const ASCII_LEAKED = String.raw` _    ___   _   _  _____ ___
| |  | __| /_\ | |/ / __|   \
| |__| _| / _ \| ' <| _|| |) |
|____|___/_/ \_\_|\_\___|___/`;


function genLog(rng: () => number, ja: boolean, proc: string, phrase: string): string {
  const pick = <T>(a: T[]): T => a[Math.floor(rng() * a.length)] as T;
  const tickets = ja
    ? ["ログインできない", "請求書が二重に出た", "ボタンの色を変えて", "本番が遅い", "CSV が文字化け", "パスワードを忘れた"]
    : ["cannot log in", "invoice sent twice", "change the button color", "prod is slow", "CSV export is garbled", "forgot my password"];
  const lines: string[] = [];
  let t = 2 * 3600;
  for (let i = 0; i < 240; i++) {
    t += 3 + Math.floor(rng() * 20);
    const ts = `${String(Math.floor(t / 3600)).padStart(2, "0")}:${String(Math.floor(t / 60) % 60).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
    const id = 4000 + i;
    if (i % 37 === 11) {
      lines.push(`${ts} ${proc}  #${id} "${pick(tickets)}" → FORWARD to haruki@deadline.corp (${ja ? "件名: 至急直して、あと誰にも言わないで" : "subject: pls fix asap, also don't tell anyone"})`);
    } else {
      lines.push(`${ts} ${proc}  #${id} "${pick(tickets)}" → reply "${phrase}" → status=CLOSED`);
    }
  }
  return lines.join("\n");
}

export function buildContent(l: Locale, e: EraId): Content {
  const ja = l === "ja";
  const P = eraPack(l, e);
  const procName = P.proc.split(" ")[0] as string;
  const t = (en: string, jp: string): string => (ja ? jp : en);

  const missions: Mission[] = [
    {
      code: "M0",
      title: t("00:00 GHOST BOOT", "00:00 ゴースト起動"),
      heatLabel: "TRACE",
      rate: 0,
      toastRate: 0,
      brief: P.m0brief,
      start: "ghost",
      net: { nodes: [{ id: "ghost", x: 0.5, y: 0.45 }], edges: [] },
      hosts: {
        ghost: {
          fs: {
            "layoff_email.txt": P.email,
            "toolkit.sealed": "__SEALED__",
            "note_to_self.txt": t(
              "toolkit passphrase = how many days of paid leave they still owe me, then 'days'.\n(I never remember. whoami does.)",
              "ツールキットの合言葉 = 会社がまだ消化させてくれてない有給の日数 + 'days'\n(自分では覚えてない。whoami なら知ってる)",
            ),
          },
        },
      },
      objectives: [
        ["ls", t("look around with ls", "ls で周りを見る")],
        ["read", t("read your note to self", "自分宛てのメモを読む")],
        ["unlock", t("unlock <passphrase> the toolkit", "unlock <合言葉> でツールキットを開ける")],
      ],
      chips: ["help", "ls", "cat ", "whoami", "unlock "],
      failText: t("You fell asleep on the keyboard. The toolkit stays sealed.", "キーボードの上で寝落ちした。ツールキットは封印されたままだ。"),
      hook(ctx, c, a) {
        if (c === "ls") ctx.done("ls");
        if (c === "cat" && /note/.test(a[0] ?? "") && typeof ctx.readFile(a[0] ?? "") === "string") ctx.done("read");
        if (c === "unlock") {
          if (a.join("").toLowerCase() === "18days") {
            void ctx.progress(t("unsealing toolkit", "ツールキット展開中"), 1200).then(() => {
              ctx.out(t("toolkit online: scan · connect · get · bounce · jam · broadcast", "ツールキット起動: scan · connect · get · bounce · jam · broadcast"), "amber");
              ctx.done("unlock");
            });
          } else {
            ctx.out(t("wrong passphrase. (hint: whoami)", "合言葉が違う。(ヒント: whoami)"), "err");
            ctx.heat(10);
          }
          return true;
        }
        return false;
      },
    },
    {
      code: "M1",
      title: t("01:10 NO DIRECT ROUTE", "01:10 正面からは入れない"),
      heatLabel: "TRACE",
      rate: 1.3,
      toastRate: 0.08,
      brief: ja
        ? [
            "01:10。Deadline Industries のネットワークを覗く。",
            "scan で見えるものを全部見ろ。",
            "自宅から直接入ると一発でバレる。自分の中継 relay を経由して gateway へ。",
            "[TRACE] 侵入先にいる間だけ上がる。100% で追跡完了。",
          ]
        : [
            "01:10. Time to look at Deadline Industries' network.",
            "Use scan to see everything you can.",
            "Going in straight from home gets you caught. Hop through your relay to reach the gateway.",
            "[TRACE] only climbs while you're inside. At 100% they have you.",
          ],
      start: "ghost",
      scan: [
        ["relay", t("your own relay box. the only friend you have tonight", "自分の中継機。今夜唯一の味方")],
        ["gateway", t("deadline.corp front gateway. refuses home connections", "deadline.corp の玄関。自宅回線お断り")],
        ["coffee-iot", t("smart coffee machine. 503 since 2023", "スマートコーヒーメーカー。2023 年から 503")],
      ],
      net: {
        nodes: [
          { id: "ghost", x: 0.12, y: 0.5 },
          { id: "relay", x: 0.42, y: 0.5, hidden: true },
          { id: "gateway", x: 0.78, y: 0.28, hidden: true },
          { id: "coffee-iot", x: 0.78, y: 0.74, hidden: true },
        ],
        edges: [
          ["ghost", "relay"],
          ["relay", "gateway"],
          ["relay", "coffee-iot"],
        ],
      },
      hosts: {
        ghost: {
          fs: { "todo.txt": t("- [ ] get back in\n- [ ] find out what the 'AI Engineer' really is\n- [ ] sleep (optional)", "- [ ] 中に戻る\n- [ ] 「AI エンジニア」の正体を暴く\n- [ ] 寝る (任意)") },
          ssh: ["relay"],
          deny: {
            gateway: t(
              "gateway: connection from a residential line refused. (\"we only trust IPs we bought\") — use a relay.",
              "gateway: 家庭用回線からの接続は拒否されました (「買った IP しか信じない」) ── relay を経由しろ。",
            ),
          },
        },
        relay: {
          fs: {
            "motd.txt": t("relay: I forward packets and ask no questions.", "relay: パケットは運ぶ。理由は聞かない。"),
            "gossip.txt": t(
              "overheard on the wire: the gateway's signature changes every quarter.\nthis quarter it's the word management says most in meetings.",
              "回線で聞いた噂: gateway の署名は四半期ごとに変わる。\n今期は、経営陣が会議でいちばん口にする言葉らしい。",
            ),
          },
          ssh: ["gateway", "coffee-iot"],
        },
        gateway: {
          lastLogin: t("3 years ago (it-admin)", "3 年前 (情シス)"),
          breach: {
            answer: "SYNERGY",
            words: ["ROADMAP", "SYNERGY", "BACKLOG", "STANDUP", "PIVOTED", "MINDSET", "AGILITY", "OFFSITE", "SCALING", "UPSKILL"],
            tries: 4,
          },
          fs: {
            "motd.txt": t(
              "WELCOME TO DEADLINE INDUSTRIES\nSecurity is our #1 priority (after growth, synergy and the stock price).",
              "DEADLINE INDUSTRIES へようこそ\nセキュリティは最優先事項です (成長、シナジー、株価の次に)。",
            ),
          },
        },
        "coffee-iot": {
          fs: { "status.txt": t(`STATUS: 503 Service Unavailable\nSince: 2023-04-01\nTicket: closed by ${procName} ("${P.phrase}")`, `STATUS: 503 Service Unavailable\n発生: 2023-04-01\nチケット: ${procName} がクローズ (「${P.phrase}」)`) },
        },
      },
      objectives: [
        ["scan", t("scan the network", "scan でネットワークを調べる")],
        ["relay", t("connect relay", "connect relay で中継に入る")],
        ["gateway", t("breach the gateway signature via the relay", "relay 経由で gateway の署名を突破する")],
      ],
      chips: ["help", "scan", "connect relay", "connect gateway", "cat gossip.txt", "exit"],
      failText: t("Traced. Your ISP sent a polite letter. Your mom read it.", "追跡された。プロバイダから丁寧な手紙が来た。母が読んだ。"),
      onSsh(ctx, h) {
        if (h === "relay") ctx.done("relay");
        if (h === "gateway") ctx.done("gateway");
      },
    },
    {
      code: "M2",
      title: t("02:30 TANAKA'S LEGACY", "02:30 田中さんの遺産"),
      heatLabel: "TRACE",
      rate: 0.8,
      toastRate: 0.1,
      brief: ja
        ? [
            "gateway の奥に legacy-01 がある。10 年前に辞めた田中さんのサーバーだ。",
            "誰もパスワードを知らないが、誰も止められない。",
            "田中さんの引き継ぎ資料のバックアップが、なぜか自分の handover にある。手がかりを集めて中に入れ。",
            `中にある ${P.vendor} の請求書を get しろ。`,
          ]
        : [
            "Behind the gateway sits legacy-01, the server of Tanaka, who quit ten years ago.",
            "Nobody knows its password, and nobody dares turn it off.",
            "For some reason a backup of Tanaka's handover notes is in your ~/handover. Piece the clues together and get in.",
            `Grab the ${P.vendor} invoice inside with get.`,
          ],
      start: "gateway",
      pwHints: [
        t("(inner voice: did you read every file in handover, chat log included?)", "(心の声: handover のファイル、チャットログまで全部読んだか？)"),
        t("(inner voice: cat's name in lowercase, then the 4-digit birth year. probably)", "(心の声: 猫の名前は小文字、続けて生まれ年 4 桁。たぶん)"),
      ],
      net: {
        nodes: [
          { id: "ghost", x: 0.1, y: 0.5 },
          { id: "gateway", x: 0.42, y: 0.5 },
          { id: "legacy-01", x: 0.8, y: 0.5, lock: true },
        ],
        edges: [
          ["ghost", "gateway"],
          ["gateway", "legacy-01"],
        ],
      },
      hosts: {
        gateway: {
          fs: {
            handover: {
              "README.md": t(
                "# Handover (Tanaka)\n\n- legacy-01 password: the usual\n- billing batch: it works, don't touch it\n- details: ask me in person\n- questions anytime! (last day: 2016-03-31)",
                "# 引き継ぎ資料 (田中)\n\n- legacy-01 のパスワード: いつものやつ\n- 請求バッチ: 動いてるので触らないでください\n- 詳細は口頭で\n- 質問はいつでもどうぞ！(最終出社日: 2016-03-31)",
              ),
              "chat_export.txt": t(
                "[2016-03-30 09:12] Tanaka: my cat turned 2 today 🐈\n[2016-03-30 09:13] Boss: congrats! anyway about that thing\n[2016-03-30 09:13] Tanaka: (has left the company and cannot reply)",
                "[2016-03-30 09:12] 田中: うちの猫が今日で2歳になりました🐈\n[2016-03-30 09:13] 部長: おめでとう！ところで例の件だけど\n[2016-03-30 09:13] 田中: (退職済みのため返信できません)",
              ),
              "mochi.png": "__IMG_MOCHI__",
            },
          },
          ssh: ["legacy-01"],
        },
        "legacy-01": {
          password: "mochi2014",
          lastLogin: t("2016-03-31 (tanaka)", "2016-03-31 (田中)"),
          fs: {
            "vendor_invoice.txt": P.invoice,
            "DO_NOT_TOUCH.txt": t("don't touch.\nit works.\nI don't know why either.\n— Tanaka", "触るな。\n動いてるから。\n理由は俺にもわからない。\n── 田中"),
            ".tanaka_was_here": t("to whoever finds this:\nhang in there.", "このファイルを見つけたあなたへ。\nがんばれ。"),
          },
        },
      },
      objectives: [
        ["read", t("read the handover notes", "引き継ぎ資料を読む")],
        ["login", t("get into legacy-01", "legacy-01 に入る")],
        ["get", t(`get the ${P.vendor} invoice`, `${P.vendor} の請求書を get する`)],
      ],
      chips: ["help", "ls", "cd handover", "cat ", "open ", "connect legacy-01", "get "],
      failText: t("Traced. legacy-01 was the only thing they ever monitored.", "追跡された。legacy-01 だけはなぜか監視されていた。"),
      onSsh(ctx, h) {
        if (h === "legacy-01") {
          ctx.done("login");
          ctx.unlockNode("legacy-01");
        }
      },
      hook(ctx, c, a) {
        const isFile = typeof ctx.readFile(a[0] ?? "") === "string";
        if ((c === "cat" || c === "open") && isFile && ctx.hostName() === "gateway" && (ctx.cwd().includes("handover") || /handover/.test(a[0] ?? ""))) {
          ctx.done("read");
        }
        if (c === "get" && isFile && ctx.hostName() === "legacy-01" && /invoice/.test(a[0] ?? "")) {
          void ctx.progress("get vendor_invoice.txt", 1800).then(() => {
            ctx.out(t(`${P.cost} for one script. Now you're curious.`, `スクリプト 1 本に ${P.cost}。俄然、興味が湧いてきた。`), "amber");
            ctx.done("get");
          });
          return true;
        }
        return false;
      },
    },
    {
      code: "M3",
      title: t("03:00 THE CEO NEVER SLEEPS", "03:00 社長は眠らない"),
      heatLabel: "TRACE",
      rate: 0,
      toastRate: 0,
      special: "typer",
      brief: P.m3brief,
      start: "gateway",
      net: {
        nodes: [
          { id: "gateway", x: 0.5, y: 0.65 },
          { id: "CEO", x: 0.5, y: 0.2 },
        ],
        edges: [["CEO", "gateway"]],
      },
      hosts: { gateway: { fs: {} } },
      objectives: [["survive", t("keep the traffic up for 25s", "25 秒間トラフィックを流し続ける")]],
      chips: [],
      failText: t(`The CEO saw a flat line and filed a ticket. ${P.product} closed it with "${P.phrase}". Then security looked.`, `社長が平らなグラフを見てチケットを切った。${P.product}が「${P.phrase}」で閉じた。その後で情シスが見た。`),
    },
    {
      code: "M4",
      title: t(`03:40 THE ${P.product.toUpperCase()}`, `03:40 ${P.product}の正体`),
      heatLabel: "TRACE",
      rate: 0.9,
      toastRate: 0.12,
      brief: ja
        ? [`prod-api の中にいる。「${P.product}」はここで動いているはずだ。`, "ps で正体を見つけ、ログを grep して何をしているか確かめろ。", "確かめたら kill。ただし隣の給与計算には触るな。"]
        : [`You're inside prod-api. The "${P.product}" should be running here.`, "Find it with ps, then grep the log to see what it actually does.", "Once you're sure, kill it. Do not touch payroll next to it."],
      start: "prod-api",
      net: {
        nodes: [
          { id: "gateway", x: 0.12, y: 0.5 },
          { id: "prod-api", x: 0.5, y: 0.5 },
          { id: procName.toLowerCase().replace(/\.[a-z]+$/, ""), x: 0.85, y: 0.25 },
          { id: "payroll", x: 0.85, y: 0.75 },
        ],
        edges: [
          ["gateway", "prod-api"],
          ["prod-api", procName.toLowerCase().replace(/\.[a-z]+$/, "")],
          ["prod-api", "payroll"],
        ],
      },
      hosts: {
        "prod-api": {
          fs: {
            "product.log": "__LOG__",
            [P.script]: P.scriptBody,
          },
          procs: [
            { pid: 1, user: "root", cpu: 0.1, cmd: "init" },
            { pid: 233, user: "www", cpu: 1.2, cmd: "nginx" },
            { pid: 412, user: "app", cpu: 3.0, cmd: "api-server" },
            { pid: 666, user: P.vendor.toLowerCase().slice(0, 7), cpu: 97.8, cmd: P.proc },
            { pid: 777, user: "hr", cpu: 0.6, cmd: "payroll-daemon" },
          ],
        },
      },
      objectives: [
        ["ps", t(`find the ${P.product} with ps`, `ps で${P.product}を見つける`)],
        ["grep", t("grep its log for who really does the work", "ログを grep して本当の作業者を見つける")],
        ["kill", t(`kill the ${P.product}`, `${P.product}を kill`)],
      ],
      chips: ["help", "ps", "ls", `cat ${P.script}`, "grep haruki product.log", "kill "],
      failText: t(`Traced. ${P.product} closed the security alert with "${P.phrase}", but a human read it anyway.`, `追跡された。${P.product}がアラートを「${P.phrase}」で閉じたが、人間が読んでしまった。`),
      hook(ctx, c, a) {
        if (c === "ps" || c === "top") {
          ctx.done("ps");
          return false;
        }
        if (c === "cat" && a[0] === "product.log") {
          ctx.out(ctx.log());
          ctx.out(t("...too many lines. use grep.", "……行が多すぎて目が滑った。grep を使え。"), "amber");
          ctx.heat(5);
          return true;
        }
        if (c === "grep") {
          const [pat, file] = a;
          if (!pat || !file) {
            ctx.out(t("usage: grep <pattern> <file>", "usage: grep <パターン> <ファイル>"), "err");
            return true;
          }
          const f = ctx.readFile(file);
          if (f == null || typeof f !== "string") {
            ctx.out(t(`grep: ${file}: no such file`, `grep: ${file}: そんなファイルはない`), "err");
            return true;
          }
          const txt = f === "__LOG__" ? ctx.log() : f;
          const hits = txt.split("\n").filter((x) => x.toLowerCase().includes(pat.toLowerCase()));
          for (const x of hits.slice(0, 30)) ctx.out(x, /haruki|FORWARD/.test(x) ? "amber" : "normal");
          if (!hits.length) ctx.out(t("(no match)", "(該当なし)"), "dim");
          if (hits.length > 30) ctx.out(t(`... ${hits.length - 30} more lines`, `... ほか ${hits.length - 30} 行`), "dim");
          if (hits.some((x) => /haruki/.test(x))) {
            ctx.out(P.reveal, "err");
            ctx.done("grep");
          }
          return true;
        }
        if (c !== "kill") return false;
        const host = ctx.host();
        const pid = Number(a.filter((x) => !x.startsWith("-"))[0]);
        const proc = host.procs?.find((p) => p.pid === pid);
        if (!proc) {
          ctx.out(t(`kill: (${a.join(" ") || "?"}) - no such process`, `kill: (${a.join(" ") || "?"}) - そのプロセスはありません`), "err");
          ctx.heat(3);
          return true;
        }
        if (pid === 666) {
          host.procs = host.procs?.filter((p) => p.pid !== 666);
          ctx.out(`[1]+  Killed  ${P.proc}`, "amber");
          ctx.out(P.killLine);
          ctx.done("kill");
        } else if (pid === 777) {
          ctx.out(t("You stopped payroll-daemon.", "payroll-daemon を止めた。"), "err");
          ctx.out(t("Haruki's salary stopped too. That was the one person on your side.", "ハルキの給料も止まった。唯一の味方だったのに。"), "err");
          ctx.heat(100);
        } else if (pid === 1) {
          ctx.out(t("You tried to kill init. The server quietly declined and wrote your IP down.", "init を kill しようとした。サーバーは静かに断り、あなたの IP をメモした。"), "err");
          ctx.heat(15);
        } else {
          host.procs = host.procs?.filter((p) => p.pid !== pid);
          ctx.out(t(`You stopped ${proc.cmd}. An outage page went out. People are waking up.`, `${proc.cmd} を止めた。障害通知が飛んだ。誰かが起き始めている。`), "err");
          ctx.heat(28);
        }
        return true;
      },
    },
    {
      code: "M5",
      title: t("05:00 ALL-HANDS", "05:00 全社朝会"),
      heatLabel: "TRACE",
      rate: 0.25,
      toastRate: 0,
      special: "release",
      brief: P.m5brief,
      start: "ghost",
      net: {
        nodes: [
          { id: "ghost", x: 0.1, y: 0.5 },
          { id: "relay", x: 0.35, y: 0.5 },
          { id: "gateway", x: 0.6, y: 0.28 },
          { id: "intranet", x: 0.6, y: 0.74 },
          { id: "screens", x: 0.88, y: 0.5 },
        ],
        edges: [
          ["ghost", "relay"],
          ["relay", "gateway"],
          ["relay", "intranet"],
          ["gateway", "screens"],
          ["intranet", "screens"],
        ],
      },
      hosts: {
        ghost: {
          fs: {
            "truth.md": P.truth,
          },
        },
      },
      objectives: [
        ["deploy", t("broadcast --all-hands", "broadcast --all-hands を実行")],
        ["qte", t("shake off every countermeasure", "向こうの対応を全部振り切る")],
        ["ship", t("the truth is on every screen", "全社の画面に真実を流す")],
      ],
      chips: ["help", "cat truth.md", "broadcast --all-hands"],
      failText: t(`Traced mid-broadcast. The screens show the CEO's slides instead. Slide 1: "${P.product}: Our People Are Our Greatest Asset".`, `放送中に追跡された。画面には社長のスライドが流れた。1 枚目:「${P.product} ── 人こそ最大の資産」`),
      hook(ctx, c, a) {
        if (c !== "broadcast") return false;
        if (!a.includes("--all-hands")) {
          ctx.out(t("broadcast to: yourself. you nod in agreement. (try --all-hands)", "放送先: 自分。深くうなずいた。(--all-hands をつけろ)"), "dim");
          return true;
        }
        ctx.startRelease();
        return true;
      },
    },
  ];

  const endings: Record<EndingId, Ending> = ja
    ? {
        legend: { title: "GHOST", text: P.legend },
        pro: { title: "伝説の元社員", text: P.pro },
        alive: { title: "バレたけど勝った", text: P.alive },
        free: { title: "おやすみ", text: P.free },
      }
    : {
        legend: { title: "GHOST", text: P.legend },
        pro: { title: "Legendary Ex-Employee", text: P.pro },
        alive: { title: "Caught, But Won", text: P.alive },
        free: { title: "Good Night", text: P.free },
      };

  return {
    missions,
    toasts: P.toasts,
    qtes: P.qtes,
    endings,
    fakeTraffic: P.traffic,
    bossBad: P.bossBad,
    bossOk: P.bossOk,
    ascii: { mochi: ASCII_MOCHI, leaked: ASCII_LEAKED },
    log: (rng) => genLog(rng, ja, procName, P.phrase),
  };
}
