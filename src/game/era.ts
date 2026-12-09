import type { Locale } from "../i18n";
import type { Qte, Toast } from "./types";

/*
 * Era modes. Same story skeleton every time: the company replaces its engineers with whatever
 * that year's hype was, and you break back in to show everyone what it really is.
 * All vendors, products and people are fictional parodies.
 */

export type EraId = "1999" | "2008" | "2016" | "2026";
export const ERAS: EraId[] = ["1999", "2008", "2016", "2026"];
const KEY = "loe-era";

function load(): EraId {
  try {
    const v = localStorage.getItem(KEY);
    if (v && (ERAS as string[]).includes(v)) return v as EraId;
  } catch {
    /* storage blocked */
  }
  return "2026";
}
let current: EraId = typeof localStorage === "undefined" ? "2026" : load();
export function era(): EraId {
  return current;
}
export function setEra(e: EraId): void {
  current = e;
  try {
    localStorage.setItem(KEY, e);
  } catch {
    /* ignore */
  }
}

/** phosphor palette per era (main, dim, dark, darker, highlight) */
export const PALETTE: Record<EraId, { g: number; g2: number; g3: number; g4: number; amber: number; bg: number; ink: number }> = {
  "1999": { g: 0xffb347, g2: 0xc77a1e, g3: 0x5a3608, g4: 0x2e1b04, amber: 0xfff0b0, bg: 0x0a0602, ink: 0x120a02 },
  "2008": { g: 0x7fdcff, g2: 0x3b9ccc, g3: 0x154a66, g4: 0x0a2636, amber: 0xffd34d, bg: 0x03070a, ink: 0x050d12 },
  "2016": { g: 0xd59bff, g2: 0x9a5fd0, g3: 0x45216a, g4: 0x231036, amber: 0x5dffc8, bg: 0x07040a, ink: 0x0c0612 },
  "2026": { g: 0x33ff66, g2: 0x1fae47, g3: 0x0d4a1f, g4: 0x082a12, amber: 0xffb000, bg: 0x040705, ink: 0x061008 },
};

export interface EraPack {
  /** label for the era picker */
  label: string;
  tag: string;
  /** what replaced the engineers */
  product: string;
  vendor: string;
  /** the process name on prod */
  proc: string;
  script: string;
  scriptBody: string;
  /** the one reply the product ever gives */
  phrase: string;
  cost: string;
  chat: string;
  m0brief: string[];
  email: string;
  invoice: string;
  m3brief: string[];
  reveal: string;
  killLine: string;
  m5brief: string[];
  truth: string;
  legend: string;
  pro: string;
  alive: string;
  free: string;
  toasts: Toast[];
  qtes: Omit<Qte, "ms">[];
  traffic: string;
  bossBad: string[];
  bossOk: string[];
  rain: string[];
  boot: [string, "dim" | "amber" | "err"][];
}

const QTE_BASE_EN: Omit<Qte, "ms">[] = [
  { question: "[!] IT noticed your session", want: "reroute" },
  { question: "[!] CEO is typing: \"who is this\"", want: "ignore" },
  { question: "[!] firewall rules just changed", want: "hop" },
  { question: "[!] your session is about to time out", want: "keepalive" },
  { question: "[!] Haruki: \"senpai, is this you?\"", want: "yes" },
  { question: "[!] PR started drafting an apology", want: "too late" },
];
const QTE_BASE_JA: Omit<Qte, "ms">[] = [
  { question: "[!] 情シスがあなたのセッションに気づいた", want: "reroute" },
  { question: "[!] 社長:「誰だこれ」と入力中", want: "ignore" },
  { question: "[!] ファイアウォールのルールが更新された", want: "hop" },
  { question: "[!] セッションがタイムアウトしかけている", want: "keepalive" },
  { question: "[!] ハルキ:「これ先輩ですか？」", want: "yes" },
  { question: "[!] 広報が謝罪文を書き始めた", want: "too late" },
];

const PACKS: Record<EraId, Record<Locale, EraPack>> = {
  "1999": {
    en: {
      label: "1999",
      tag: "Y2K · .com · 56k",
      product: "Y2K Total Compliance Suite",
      vendor: "MillenniumSoft",
      proc: "Y2KSUITE.EXE /compliant /all",
      script: "y2ksuite.bat",
      scriptBody: "@ECHO OFF\nREM MillenniumSoft Y2K Total Compliance Suite v1.0\n:LOOP\nREM every 50th system goes to the intern by fax\nIF %RANDOM% LSS 650 FAX haruki \"pls change 99 to 1999 by hand\"\nECHO Y2K OK!\nGOTO LOOP",
      phrase: "Y2K OK!",
      cost: "¥480,000,000 (paid in stock options)",
      chat: "pager",
      m0brief: [
        "December 1999. Deadline Industries renamed itself Deadline.com. The stock tripled.",
        "Then a memo came by fax: \"The Y2K Suite now handles all engineering. You may go.\"",
        "It's midnight. You're at your home PC, ghost. The modem is screaming.",
        "First, unseal the toolkit you built.",
      ],
      email: "FAX TRANSMISSION — Deadline.com\n\nTO: ALL ENGINEERS\nRE: EXCITING NEWS\n\nThe Y2K Total Compliance Suite makes all of you unnecessary.\nPlease return your pager and your 3.5\" floppies by Monday.\n\nP.S. We are now a .com company. Please say \"dot com\" when answering the phone.",
      invoice: "INVOICE — MillenniumSoft\nItem: Y2K Total Compliance Suite (Site License)\nAmount: ¥480,000,000\nIncludes: 1 batch file, 1 certificate printed on nice paper\nNote: do not open the batch file before 2000-01-01",
      m3brief: [
        "03:00. The CEO is still online on the company BBS.",
        "He's refreshing the stock ticker and the hit counter on the homepage.",
        "A gap in the modem noise would stand out. Keep hammering keys to stream fake traffic.",
        "If your line goes quiet the moment he glances at the counter, you're done. (25s)",
      ],
      reveal: "The \"Compliance Suite\" is an ECHO loop and an intern named Haruki changing 99 to 1999 by hand. He's at 41,000 records.",
      killLine: "CPU 98% → 4%. Haruki's fax machine finally stopped. Somewhere, Haruki fell asleep on a pile of printouts.",
      m5brief: [
        "05:00. Tomorrow's all-hands: \"How .com Saved Us From Y2K\".",
        "broadcast --all-hands puts the truth on every CRT in the building.",
        "They will notice while it streams. Type the commands that pop up, fast.",
      ],
      truth: "# The Y2K Success Story (the real one)\n\n- \"Compliance Suite\": y2ksuite.bat, an ECHO loop\n- cost: ¥480,000,000 in stock options\n- systems \"Y2K OK!\": 99,999\n- systems actually fixed: 41,000, by Haruki, by hand\n- recommendation: rehire the engineers before midnight on the 31st",
      legend: "Nobody traced you, not once.\nOn 2000-01-01 at 00:00, nothing broke. The engineers were back, and Haruki got New Year's off.\nThe stock still crashed in March. That one wasn't your fault.",
      pro: "They almost had you a few times. You shook them off every time.\nHaruki sent you a fax. It just said \"thank you\".",
      alive: "You got traced a lot. The truth went out anyway.\nA lawyer and, oddly, a .com recruiter paged you on the same morning.",
      free: "You hung up the modem.\nThe house went quiet. You slept until noon.\nThe Suite is still printing \"Y2K OK!\".",
      toasts: [
        { icon: "boss", who: "[PAGER] CEO", msg: "STOCK UP 300%!! WE ARE .COM NOW" },
        { icon: "boss", who: "[PAGER] CEO", msg: "put a dancing baby gif on the homepage" },
        { icon: "pm", who: "[PAGER] PM Tachibana", msg: "is the Suite Y2K compliant itself?" },
        { icon: "rookie", who: "[PAGER] Haruki", msg: "fax #3,412 received. changing 99→1999…" },
        { icon: "rookie", who: "[PAGER] Haruki", msg: "my hands are shaped like 1999 now" },
        { icon: null, who: "[PAGER] Sales", msg: "told the client we're e-business ready 🙏" },
        { icon: null, who: "[PAGER] MillenniumSoft", msg: "add the 2038 Pack for only ¥200M" },
      ],
      qtes: [...QTE_BASE_EN, { question: "[!] someone picked up the phone, the line is dropping", want: "redial" }],
      traffic: "GET /index.html  200  <blink>UNDER CONSTRUCTION</blink>\nGET /counter.cgi  200  visitors: 000042\nPOST /guestbook.cgi  201  \"cool site!! check out mine\"\nGET /stock.cgi?q=DEAD.COM  200  ▲300%\nGET /dancing_baby.gif  200  (2.1MB, 9 minutes)\nGET /y2k/status  200  Y2K OK!\nPOST /webring/next  302\nGET /frames.html  200  (best viewed in 800x600)\n",
      bossBad: ["CEO: \"Hmm, is the connection down?\"", "CEO: \"Why is the counter not moving?\"", "CEO: \"Someone call the modem guy.\""],
      bossOk: ["CEO: \"...the internet is so busy tonight\"", "CEO: (refreshes the stock ticker again)", "CEO: \"Is this what they call e-business?\""],
      rain: "Y2K .com 1999 56k ICQ BBS CGI HTML <blink> Netscape modem fax pager 2000 webring guestbook".split(" "),
      boot: [
        ["CORP-BIOS v1.99 (c) 1999 Deadline.com", "dim"],
        ["Memory test: 64MB OK", "dim"],
        ["[ OK ] Dialing 56k modem… beeeee-kshhhh", "dim"],
        ["[WARN] Year field is 2 digits. Assuming 19xx", "amber"],
        ["[ OK ] Added .com to company name (+300%)", "dim"],
        ["[FAIL] Engineers: replaced by Y2K Suite", "err"],
        ["[ OK ] Started ghost.exe", "dim"],
      ],
    },
    ja: {
      label: "1999",
      tag: "Y2K · ビットバレー · iモード",
      product: "Y2K 完全対応スイート",
      vendor: "ミレニアムソフト",
      proc: "Y2KSUITE.EXE /compliant /all",
      script: "y2ksuite.bat",
      scriptBody: "@ECHO OFF\nREM ミレニアムソフト Y2K 完全対応スイート v1.0\n:LOOP\nREM 50件に1件は新人にFAXで回す\nIF %RANDOM% LSS 650 FAX haruki \"99を1999に手で直しといて\"\nECHO Y2K OK!\nGOTO LOOP",
      phrase: "Y2K OK!",
      cost: "4億8000万円 (ストックオプション払い)",
      chat: "ポケベル",
      m0brief: [
        "1999年12月。Deadline 工業は社名を「デッドライン.com」に変えた。株価は3倍になった。",
        "そして FAX で通達が来た。「今後の開発業務は Y2K 完全対応スイートが担当します。皆さんお疲れ様でした」",
        "深夜0時。自宅の PC ghost の前。モデムがピーヒョロロと鳴っている。",
        "まずは自作ツールキットの封印を解け。",
      ],
      email: "FAX 送信票 ── デッドライン.com\n\n宛先: エンジニア各位\n件名: 明るいお知らせ\n\nY2K 完全対応スイートの導入により、皆さんは不要になりました。\nポケベルとフロッピーを月曜までに返却してください。\n\n追伸: 当社は .com 企業になりました。電話には「ドットコムです」と出てください。",
      invoice: "御請求書 ── ミレニアムソフト\n品目: Y2K 完全対応スイート (サイトライセンス)\n金額: 4億8000万円\n内訳: バッチファイル 1 本、上質紙に印刷した認定証 1 枚\n備考: 2000年1月1日まではバッチファイルを開かないでください",
      m3brief: [
        "03:00。社長がまだ社内 BBS にいる。",
        "株価とホームページのアクセスカウンターを交互にリロードしている。",
        "モデムの音が途切れると目立つ。キーを叩き続けて偽のトラフィックを流せ。",
        "社長がカウンターを見た瞬間に回線が静かだったらアウト。(25秒)",
      ],
      reveal: "「完全対応スイート」の正体は ECHO ループと、99 を 1999 に手で直し続ける新人のハルキだった。現在 41,000 件目。",
      killLine: "CPU 98% → 4%。ハルキの FAX がやっと止まった。どこかでハルキが感熱紙の山に突っ伏して眠った。",
      m5brief: [
        "05:00。明日の全社朝会のテーマは「.com が Y2K から我々を救った」。",
        "broadcast --all-hands で、社内の全 CRT に真実を流す。",
        "流している間に向こうも気づく。表示されたコマンドを素早く打って振り切れ。",
      ],
      truth: "# Y2K 対応の成功事例 (本当のやつ)\n\n- 「完全対応スイート」: y2ksuite.bat (ECHO ループ)\n- 費用: ストックオプション 4億8000万円分\n- 「Y2K OK!」と表示したシステム: 99,999 件\n- 実際に直ったシステム: 41,000 件 (全部ハルキが手で直した)\n- 提言: 大晦日の 0 時までにエンジニアを戻せ",
      legend: "最後まで誰にも追跡されなかった。\n2000年1月1日 0:00、何も壊れなかった。エンジニアは呼び戻され、ハルキは正月休みをもらえた。\n株価は 3 月に暴落した。それはあなたのせいじゃない。",
      pro: "何度か追跡されかけたが、全部振り切った。\nハルキから FAX が届いた。「ありがとうございます」とだけ書いてあった。",
      alive: "たくさん追跡された。それでも真実は流れた。\n弁護士と、なぜかビットバレーの採用担当から同じ朝にポケベルが鳴った。",
      free: "モデムを切った。\n家が静かになった。昼まで眠った。\nスイートは今も「Y2K OK!」と印字している。",
      toasts: [
        { icon: "boss", who: "[ポケベル] 社長", msg: "カブカ 300% アップ!! ワレワレハ .COM" },
        { icon: "boss", who: "[ポケベル] 社長", msg: "ホームページに踊る赤ちゃんの GIF 貼っといて" },
        { icon: "pm", who: "[ポケベル] PM 立花", msg: "スイート自体は 2000 年対応してるんですか？" },
        { icon: "rookie", who: "[ポケベル] 新人 ハルキ", msg: "FAX 3412 通目受信。99→1999 に直します…" },
        { icon: "rookie", who: "[ポケベル] 新人 ハルキ", msg: "0833 (オヤスミ) させてください" },
        { icon: null, who: "[ポケベル] 営業", msg: "お客様に「e ビジネス対応済み」って言っちゃいました🙏" },
        { icon: null, who: "[ポケベル] ミレニアムソフト", msg: "2038 年問題パックが今なら 2 億円" },
      ],
      qtes: [...QTE_BASE_JA, { question: "[!] 家族が電話を取った。回線が切れる", want: "redial" }],
      traffic: "GET /index.html  200  <blink>工事中</blink>\nGET /counter.cgi  200  あなたは 000042 人目のお客様です\nPOST /bbs.cgi  201  「相互リンクお願いします！」\nGET /stock.cgi?q=DEAD.COM  200  ▲300%\nGET /dancing_baby.gif  200  (2.1MB, 9分)\nGET /y2k/status  200  Y2K OK!\nPOST /kiriban  201  「キリ番 10000 踏みました」\nGET /frames.html  200  (800x600 推奨)\n",
      bossBad: ["社長: 「あれ、回線切れてる？」", "社長: 「カウンターが回ってないぞ」", "社長: 「モデムに詳しいやつ呼んで」"],
      bossOk: ["社長: 「……今夜はインターネットが混んでるなあ」", "社長: (また株価をリロードした)", "社長: 「これが e ビジネスか」"],
      rain: "Y2K .com 1999 56k iモード BBS CGI キリ番 工事中 ポケベル FAX ビットバレー 2000 相互リンク".split(" "),
      boot: [
        ["CORP-BIOS v1.99 (c) 1999 デッドライン.com", "dim"],
        ["メモリチェック: 64MB OK", "dim"],
        ["[ OK ] 56k モデムで接続中… ピーヒョロロ ガー", "dim"],
        ["[WARN] 年の欄が 2 桁です。19xx 年とみなします", "amber"],
        ["[ OK ] 社名に .com を付けました (+300%)", "dim"],
        ["[FAIL] エンジニア: Y2K スイートに置き換え済み", "err"],
        ["[ OK ] ghost.exe を起動しました", "dim"],
      ],
    },
  },
  "2008": {
    en: {
      label: "2008",
      tag: "Web 2.0 · Flash · iPhone",
      product: "Web 2.0 Synergy Platform",
      vendor: "FlashForward",
      proc: "synergy_platform --beta --web2.0",
      script: "synergy.sh",
      scriptBody: "#!/bin/bash\n# FlashForward Web 2.0 Synergy Platform (beta, forever)\nwhile true; do\n  show_flash_intro --skip-button=hidden\n  if (( RANDOM % 37 == 0 )); then\n    skype_call haruki \"pls update the site by hand\"\n  fi\n  echo \"Synergized! ★\"\ndone",
      phrase: "Synergized! ★",
      cost: "¥12,000,000 / month (beta pricing)",
      chat: "Skype",
      m0brief: [
        "Autumn 2008. The economy just fell over. Deadline Industries had an idea.",
        "\"Our new Web 2.0 Synergy Platform makes engineering unnecessary. It's in beta. Forever.\"",
        "It's midnight. You're at your home rig, ghost. Your phone has no apps.",
        "First, unseal the toolkit you built.",
      ],
      email: "From: ceo@deadline.co.jp\nSubject: Embracing Web 2.0 ★\n\nTeam,\n\nThe Synergy Platform is user-generated, so we no longer need engineers to generate anything.\nPlease return your laptop and your BlackBerry by Monday.\n\nSent from my iPhone (it has no copy & paste yet)",
      invoice: "INVOICE — FlashForward\nItem: Web 2.0 Synergy Platform (beta)\nMonthly: ¥12,000,000\nIncludes: 1 Flash intro (no skip button), 1 shell script, glossy buttons\nNote: please do not click Skip Intro",
      m3brief: [
        "03:00. The CEO is still online.",
        "He's watching the page-view graph in a Flash dashboard and tweeting about it.",
        "A gap in the traffic would stand out. Keep hammering keys to stream fake traffic.",
        "If your traffic is flat the moment he looks at the graph, you're done. (25s)",
      ],
      reveal: "The \"Synergy Platform\" is a Flash intro on loop and a new grad named Haruki updating the site by hand over Skype. 214 calls tonight.",
      killLine: "CPU 98% → 4%. Haruki's Skype went silent. Somewhere, Haruki fell asleep holding a flip phone.",
      m5brief: [
        "05:00. Tomorrow's all-hands: \"Web 2.0: How We Beat the Crisis\".",
        "broadcast --all-hands puts the truth on every screen in the building.",
        "They will notice while it streams. Type the commands that pop up, fast.",
      ],
      truth: "# Our Web 2.0 Success Story (the real one)\n\n- \"Synergy Platform\": synergy.sh, a Flash intro and a while loop\n- cost: ¥12,000,000 / month\n- tasks \"Synergized! ★\": 9,999\n- tasks actually done: 214, by Haruki, over Skype\n- recommendation: rehire the engineers, give Haruki a week off",
      legend: "Nobody traced you, not once.\nOn Monday the engineers were rehired and the beta was finally, mercifully, ended.\nNobody knows who did it.",
      pro: "They almost had you a few times. You shook them off every time.\nHaruki sent you a Skype message. It just said \"thank you\".",
      alive: "You got traced a lot. The truth went out anyway.\nA lawyer and, oddly, a recruiter called your flip phone on the same morning.",
      free: "You closed the laptop.\nYou slept until morning for the first time in years.\nThe Synergy Platform is still in beta.",
      toasts: [
        { icon: "boss", who: "[Skype] CEO", msg: "can we make the logo more glossy" },
        { icon: "boss", who: "[Skype] CEO", msg: "let's put the company on Second Life" },
        { icon: "pm", who: "[Skype] PM Tachibana", msg: "the client wants it to work on keitai AND iPhone" },
        { icon: "rookie", who: "[Skype] Haruki", msg: "updating the site by hand again… call #214" },
        { icon: "rookie", who: "[Skype] Haruki", msg: "my job offer got cancelled, is this one real?" },
        { icon: null, who: "[Skype] Sales", msg: "told the client we're \"in the cloud\" 🙏" },
        { icon: null, who: "[Skype] FlashForward", msg: "Synergy 3.0 beta is coming! (2.0 is still beta)" },
      ],
      qtes: [...QTE_BASE_EN, { question: "[!] the Flash plugin crashed", want: "reload" }],
      traffic: "GET /index.swf  200  (Skip Intro ▸ hidden)\nGET /tagcloud  200  synergy SYNERGY web2.0 beta\nPOST /blog/comments  201  \"first!!\"\nGET /widgets/sidebar  200  (47 widgets)\nGET /logo_reflection.png  200  (extra glossy)\nPOST /digg  302\nGET /rss.xml  200\nGET /mashup?with=maps  200\n",
      bossBad: ["CEO: \"Is the site down? Tweet that it's not.\"", "CEO: \"Why is the graph flat? Is it the economy?\"", "CEO: \"Someone call the Flash guy.\""],
      bossOk: ["CEO: \"...so this is Web 2.0\"", "CEO: (tweets \"busy night at the office!\")", "CEO: \"Is that Ajax?\" (it is not)"],
      rain: "Web2.0 beta Flash iPhone Ajax RSS blog mashup tag widget Skype glossy Digg cloud SaaS".split(" "),
      boot: [
        ["CORP-BIOS v2.0 beta (c) 2008 Deadline Industries", "dim"],
        ["Memory check: 2048MB OK (1900MB in use by Flash)", "dim"],
        ["[ OK ] Applying glossy reflection to logo", "dim"],
        ["[WARN] Economy not found. Continuing in beta", "amber"],
        ["[ OK ] Posted \"we're Web 2.0\" to the blog", "dim"],
        ["[FAIL] Engineers: replaced by Synergy Platform", "err"],
        ["[ OK ] Started ghost", "dim"],
      ],
    },
    ja: {
      label: "2008",
      tag: "Web 2.0 · Flash · iPhone 3G",
      product: "Web 2.0 シナジープラットフォーム",
      vendor: "フラッシュフォワード",
      proc: "synergy_platform --beta --web2.0",
      script: "synergy.sh",
      scriptBody: "#!/bin/bash\n# フラッシュフォワード Web 2.0 シナジープラットフォーム (永遠のベータ)\nwhile true; do\n  show_flash_intro --skip-button=hidden\n  if (( RANDOM % 37 == 0 )); then\n    skype_call haruki \"サイト手で更新しといて\"\n  fi\n  echo \"Synergized! ★\"\ndone",
      phrase: "Synergized! ★",
      cost: "月額 1200万円 (ベータ価格)",
      chat: "Skype",
      m0brief: [
        "2008年秋。リーマンショックで景気が吹っ飛んだ。Deadline 工業は閃いた。",
        "「Web 2.0 シナジープラットフォームの導入で、開発業務は不要になりました。なお、永遠にベータです」",
        "深夜0時。自宅のリグ ghost の前。ケータイにはアプリがひとつもない。",
        "まずは自作ツールキットの封印を解け。",
      ],
      email: "From: ceo@deadline.co.jp\n件名: Web 2.0 時代へ ★\n\n各位\n\nシナジープラットフォームはユーザー参加型なので、エンジニアが何かを作る必要はなくなりました。\nPC とケータイを月曜までに返却してください。\n\niPhone から送信 (まだコピペできません)",
      invoice: "御請求書 ── フラッシュフォワード\n品目: Web 2.0 シナジープラットフォーム (ベータ)\n月額: 1200万円\n内訳: Flash イントロ 1 本 (スキップボタンなし)、シェルスクリプト 1 本、ツヤツヤのボタン\n備考: 「イントロをスキップ」は押さないでください",
      m3brief: [
        "03:00。社長がまだオンラインだ。",
        "Flash 製のダッシュボードで PV のグラフを眺めながら、ブログを更新している。",
        "通信が途切れると目立つ。キーを叩き続けて偽のトラフィックを流せ。",
        "社長がグラフを見た瞬間に通信が止まっていたらアウト。(25秒)",
      ],
      reveal: "「シナジープラットフォーム」の正体は、ループする Flash イントロと、Skype で呼ばれて手作業でサイトを更新する新卒のハルキだった。今夜 214 回目。",
      killLine: "CPU 98% → 4%。ハルキの Skype が静かになった。どこかでハルキがケータイを握ったまま眠った。",
      m5brief: [
        "05:00。明日の全社朝会のテーマは「Web 2.0 で不況を乗り越えた」。",
        "broadcast --all-hands で、社内の全画面に真実を流す。",
        "流している間に向こうも気づく。表示されたコマンドを素早く打って振り切れ。",
      ],
      truth: "# Web 2.0 の成功事例 (本当のやつ)\n\n- 「シナジープラットフォーム」: synergy.sh (Flash イントロ + while ループ)\n- 費用: 月 1200 万円\n- 「Synergized! ★」したタスク: 9,999 件\n- 実際に終わったタスク: 214 件 (全部ハルキが Skype で受けて手作業)\n- 提言: エンジニアを戻せ。ハルキに 1 週間休みをやれ",
      legend: "最後まで誰にも追跡されなかった。\n月曜、エンジニアは呼び戻され、ベータはやっと終わった。\n誰がやったのかは、誰も知らない。",
      pro: "何度か追跡されかけたが、全部振り切った。\nハルキから Skype が届いた。「ありがとうございます」とだけ書いてあった。",
      alive: "たくさん追跡された。それでも真実は流れた。\n弁護士と、なぜか採用担当から同じ朝にケータイが鳴った。",
      free: "PC を閉じた。\n何年ぶりかに朝まで眠った。\nシナジープラットフォームは今もベータだ。",
      toasts: [
        { icon: "boss", who: "[Skype] 社長", msg: "ロゴをもっとツヤツヤにできない？" },
        { icon: "boss", who: "[Skype] 社長", msg: "セカンドライフに支社を出そう" },
        { icon: "pm", who: "[Skype] PM 立花", msg: "お客様が「ケータイでも iPhone でも見たい」と" },
        { icon: "rookie", who: "[Skype] 新卒 ハルキ", msg: "またサイトを手で更新してます… 214 回目" },
        { icon: "rookie", who: "[Skype] 新卒 ハルキ", msg: "内定取り消されかけたんですけど、ここは大丈夫ですか" },
        { icon: null, who: "[Skype] 営業", msg: "お客様に「クラウド対応です」って言っちゃいました🙏" },
        { icon: null, who: "[Skype] フラッシュフォワード", msg: "シナジー 3.0 ベータ公開予定！(2.0 はまだベータ)" },
      ],
      qtes: [...QTE_BASE_JA, { question: "[!] Flash プラグインがクラッシュした", want: "reload" }],
      traffic: "GET /index.swf  200  (イントロをスキップ ▸ 非表示)\nGET /tagcloud  200  シナジー Web2.0 ベータ\nPOST /blog/comments  201  「1 ゲット」\nGET /widgets/sidebar  200  (ブログパーツ 47 個)\nGET /logo_reflection.png  200  (ツヤ増し)\nPOST /hatebu  302\nGET /rss.xml  200\nGET /mashup?with=maps  200\n",
      bossBad: ["社長: 「あれ、サイト落ちてる？落ちてないってブログに書いて」", "社長: 「グラフが平らだぞ。不況のせいか？」", "社長: 「Flash に詳しいやつ呼んで」"],
      bossOk: ["社長: 「……これが Web 2.0 か」", "社長: (ブログに「今夜も会社は大忙し！」と書いた)", "社長: 「お、Ajax？」(違う)"],
      rain: "Web2.0 ベータ Flash iPhone Ajax RSS ブログ mixi 2ch ニコニコ ケータイ Skype ツヤツヤ はてブ クラウド".split(" "),
      boot: [
        ["CORP-BIOS v2.0 beta (c) 2008 Deadline 工業", "dim"],
        ["メモリチェック: 2048MB OK (うち Flash 1900MB)", "dim"],
        ["[ OK ] ロゴに映り込みを追加しています", "dim"],
        ["[WARN] 景気が見つかりません。ベータ版で続行します", "amber"],
        ["[ OK ] ブログに「Web 2.0 始めました」を投稿", "dim"],
        ["[FAIL] エンジニア: シナジープラットフォームに置き換え済み", "err"],
        ["[ OK ] ghost を起動しました", "dim"],
      ],
    },
  },
  "2016": {
    en: {
      label: "2016",
      tag: "Blockchain · IoT · Chatbots",
      product: "Blockchain IoT Big Data Platform",
      vendor: "ChainSense",
      proc: "chainsense --blockchain --iot --bigdata --ai",
      script: "chainsense.sh",
      scriptBody: "#!/bin/bash\n# ChainSense Blockchain IoT Big Data Platform (Industry 4.0 Edition)\n# the \"blockchain\" is ledger_final_v3.xlsx on the shared drive\nwhile true; do\n  if (( RANDOM % 37 == 0 )); then\n    chatbot_dm haruki \"pls update the xlsx by hand\"\n  fi\n  echo \"On-chain ✓\"\ndone",
      phrase: "On-chain ✓",
      cost: "¥30,000,000 / month (paid in tokens, somehow)",
      chat: "Chat",
      m0brief: [
        "2016. Everything is a microservice, every fridge is IoT, every problem is a blockchain.",
        "Deadline Industries announced: \"Our Blockchain IoT Big Data Platform will now do all engineering.\"",
        "It's midnight. You're at your home rig, ghost. A chatbot is asking how your day was.",
        "First, unseal the toolkit you built.",
      ],
      email: "From: ceo@deadline.co.jp\nSubject: Disrupting ourselves 🚀\n\nTeam,\n\nWe've put engineering on the blockchain. It is now decentralized, which means nobody does it.\nPlease return your laptop and your standing desk by Monday.\n\nThis message was sent by our chatbot, Deadline-kun.",
      invoice: "INVOICE — ChainSense\nItem: Blockchain IoT Big Data Platform (Industry 4.0 Edition)\nMonthly: ¥30,000,000\nIncludes: 1 shell script, 1 shared Excel file called \"blockchain\", 3 microservices to book a meeting room\nNote: please do not open the Excel file",
      m3brief: [
        "03:00. The CEO is still online.",
        "He's watching the Big Data dashboard on his smartwatch.",
        "A gap in the traffic would stand out. Keep hammering keys to stream fake traffic.",
        "If your traffic is flat the moment he looks at the graph, you're done. (25s)",
      ],
      reveal: "The \"Blockchain\" is an Excel file on the shared drive, and the \"Platform\" is a new grad named Haruki updating it by hand. Row 214,000.",
      killLine: "CPU 98% → 4%. The chatbot stopped DMing Haruki. Somewhere, Haruki fell asleep on a standing desk.",
      m5brief: [
        "05:00. Tomorrow's all-hands: \"Industry 4.0: Our Blockchain Journey\".",
        "broadcast --all-hands puts the truth on every screen in the building.",
        "They will notice while it streams. Type the commands that pop up, fast.",
      ],
      truth: "# Our Blockchain Success Story (the real one)\n\n- \"Platform\": chainsense.sh and ledger_final_v3.xlsx\n- cost: ¥30,000,000 / month\n- transactions \"On-chain ✓\": 9,999\n- transactions actually recorded: 214,000 rows, typed by Haruki\n- recommendation: rehire the engineers, give Haruki a week off (a real one, not \"work-style reform\")",
      legend: "Nobody traced you, not once.\nOn Monday the engineers were rehired and the Excel file was finally, gently, archived.\nNobody knows who did it.",
      pro: "They almost had you a few times. You shook them off every time.\nHaruki sent you a DM. It just said \"thank you\".",
      alive: "You got traced a lot. The truth went out anyway.\nA lawyer and, oddly, a recruiter messaged you on the same morning.",
      free: "You closed the laptop.\nYou slept until morning. Your smartwatch congratulated you.\nThe Platform is still saying \"On-chain ✓\".",
      toasts: [
        { icon: "boss", who: "[Chat] CEO", msg: "can we put the coffee machine on the blockchain" },
        { icon: "boss", who: "[Chat] CEO", msg: "work-style reform: overtime is now invisible" },
        { icon: "pm", who: "[Chat] PM Tachibana", msg: "booking a room needs 3 microservices now??" },
        { icon: "rookie", who: "[Chat] Haruki", msg: "updated the blockchain (xlsx) again… row 214,000" },
        { icon: "rookie", who: "[Chat] Haruki", msg: "the chatbot keeps asking me how I feel" },
        { icon: null, who: "[Chat] Sales", msg: "told the client we're Industry 4.0 🙏" },
        { icon: null, who: "[Chat] ChainSense", msg: "upgrade to Blockchain AI Edition for ¥60M" },
      ],
      qtes: [...QTE_BASE_EN, { question: "[!] the Excel file is locked by another user", want: "read only" }],
      traffic: "GET /api/v1/microservice-17/health  200\nPOST /iot/fridge/telemetry  201  {\"milk\":\"low\"}\nGET /bigdata/dashboard  200  (it's a pie chart)\nPOST /chatbot/feel  200  \"how was your day? 😊\"\nGET /blockchain/ledger_final_v3.xlsx  200\nPOST /meeting-room/book  202  (via 3 services)\nGET /api/v2/microservice-17/health  200\n",
      bossBad: ["CEO: \"Is the platform down? Ask the chatbot.\"", "CEO: \"Why is the Big Data so small?\"", "CEO: \"Someone call the blockchain guy.\""],
      bossOk: ["CEO: \"...so this is Industry 4.0\"", "CEO: (smartwatch: \"you've been standing for 2 minutes!\")", "CEO: \"Is that Kubernetes?\" (it is not)"],
      rain: "blockchain IoT BigData microservice k8s Docker chatbot FinTech AI deep-learning Slack Industry4.0 PokemonGO".split(" "),
      boot: [
        ["CORP-BIOS v4.0 (c) 2016 Deadline Industries (Industry 4.0 Edition)", "dim"],
        ["Memory check: 16384MB OK (12288MB in use by chat app)", "dim"],
        ["[ OK ] Starting 47 microservices", "dim"],
        ["[WARN] Blockchain is an Excel file. Continuing", "amber"],
        ["[ OK ] Overtime hidden (work-style reform)", "dim"],
        ["[FAIL] Engineers: replaced by Blockchain IoT Platform", "err"],
        ["[ OK ] Started ghost", "dim"],
      ],
    },
    ja: {
      label: "2016",
      tag: "第4次産業革命 · IoT · FinTech",
      product: "ブロックチェーン IoT ビッグデータ基盤",
      vendor: "チェインセンス",
      proc: "chainsense --blockchain --iot --bigdata --ai",
      script: "chainsense.sh",
      scriptBody: "#!/bin/bash\n# チェインセンス ブロックチェーン IoT ビッグデータ基盤 (第4次産業革命エディション)\n# 「ブロックチェーン」の実体は共有フォルダの 台帳_最終_v3.xlsx\nwhile true; do\n  if (( RANDOM % 37 == 0 )); then\n    chatbot_dm haruki \"xlsx を手で更新しといて\"\n  fi\n  echo \"On-chain ✓\"\ndone",
      phrase: "On-chain ✓",
      cost: "月額 3000万円 (なぜかトークン払い)",
      chat: "チャット",
      m0brief: [
        "2016年。すべてはマイクロサービスに、冷蔵庫は IoT に、課題はブロックチェーンになった。",
        "Deadline 工業は発表した。「今後の開発業務は、ブロックチェーン IoT ビッグデータ基盤が担います」",
        "深夜0時。自宅のリグ ghost の前。チャットボットが「今日はどんな一日でしたか？」と聞いてくる。",
        "まずは自作ツールキットの封印を解け。",
      ],
      email: "From: ceo@deadline.co.jp\n件名: 第4次産業革命に向けて 🚀\n\n各位\n\n開発業務をブロックチェーン化しました。非中央集権なので、誰もやりません。\nPC とスタンディングデスクを月曜までに返却してください。\n\nこのメッセージは当社チャットボット「デッドラインくん」が送信しました。",
      invoice: "御請求書 ── チェインセンス\n品目: ブロックチェーン IoT ビッグデータ基盤 (第4次産業革命エディション)\n月額: 3000万円\n内訳: シェルスクリプト 1 本、「ブロックチェーン」という名前の共有 Excel 1 個、会議室予約用マイクロサービス 3 個\n備考: Excel は開かないでください",
      m3brief: [
        "03:00。社長がまだオンラインだ。",
        "スマートウォッチでビッグデータのダッシュボードを眺めている。",
        "通信が途切れると目立つ。キーを叩き続けて偽のトラフィックを流せ。",
        "社長がグラフを見た瞬間に通信が止まっていたらアウト。(25秒)",
      ],
      reveal: "「ブロックチェーン」の正体は共有フォルダの Excel で、「基盤」の正体はそれを手で更新し続ける新卒のハルキだった。現在 214,000 行目。",
      killLine: "CPU 98% → 4%。チャットボットがハルキに DM するのをやめた。どこかでハルキがスタンディングデスクで立ったまま眠った。",
      m5brief: [
        "05:00。明日の全社朝会のテーマは「第4次産業革命: 当社のブロックチェーン戦略」。",
        "broadcast --all-hands で、社内の全画面に真実を流す。",
        "流している間に向こうも気づく。表示されたコマンドを素早く打って振り切れ。",
      ],
      truth: "# ブロックチェーン活用の成功事例 (本当のやつ)\n\n- 「基盤」: chainsense.sh と 台帳_最終_v3.xlsx\n- 費用: 月 3000 万円\n- 「On-chain ✓」した取引: 9,999 件\n- 実際に記録された取引: 214,000 行 (全部ハルキが手入力)\n- 提言: エンジニアを戻せ。ハルキに 1 週間休みをやれ (「働き方改革」じゃない本物の休みを)",
      legend: "最後まで誰にも追跡されなかった。\n月曜、エンジニアは呼び戻され、Excel はそっとアーカイブされた。\n誰がやったのかは、誰も知らない。",
      pro: "何度か追跡されかけたが、全部振り切った。\nハルキから DM が届いた。「ありがとうございます」とだけ書いてあった。",
      alive: "たくさん追跡された。それでも真実は流れた。\n弁護士と、なぜか採用担当から同じ朝に連絡が来た。",
      free: "PC を閉じた。\n朝まで眠った。スマートウォッチに褒められた。\n基盤は今も「On-chain ✓」と返している。",
      toasts: [
        { icon: "boss", who: "[チャット] 社長", msg: "コーヒーメーカーもブロックチェーンに載せられない？" },
        { icon: "boss", who: "[チャット] 社長", msg: "働き方改革で残業は見えなくなりました" },
        { icon: "pm", who: "[チャット] PM 立花", msg: "会議室の予約にマイクロサービス 3 つ必要なんですか？" },
        { icon: "rookie", who: "[チャット] 新卒 ハルキ", msg: "ブロックチェーン (xlsx) 更新しました… 214,000 行目" },
        { icon: "rookie", who: "[チャット] 新卒 ハルキ", msg: "チャットボットに毎日気分を聞かれます" },
        { icon: null, who: "[チャット] 営業", msg: "お客様に「第4次産業革命対応」って言っちゃいました🙏" },
        { icon: null, who: "[チャット] チェインセンス", msg: "ブロックチェーン AI エディションが月 6000 万円" },
      ],
      qtes: [...QTE_BASE_JA, { question: "[!] Excel が他のユーザーにロックされている", want: "read only" }],
      traffic: "GET /api/v1/microservice-17/health  200\nPOST /iot/fridge/telemetry  201  {\"牛乳\":\"残りわずか\"}\nGET /bigdata/dashboard  200  (円グラフ 1 枚)\nPOST /chatbot/feel  200  「今日はどんな一日でしたか？😊」\nGET /blockchain/台帳_最終_v3.xlsx  200\nPOST /meeting-room/book  202  (サービス 3 つ経由)\nGET /api/v2/microservice-17/health  200\n",
      bossBad: ["社長: 「基盤落ちてる？チャットボットに聞いて」", "社長: 「ビッグデータが小さいぞ」", "社長: 「ブロックチェーンに詳しいやつ呼んで」"],
      bossOk: ["社長: 「……これが第4次産業革命か」", "社長: (スマートウォッチ「2 分間立っています！」)", "社長: 「お、Kubernetes？」(違う)"],
      rain: "ブロックチェーン IoT ビッグデータ マイクロサービス k8s Docker チャットボット FinTech AI 働き方改革 ポケモンGO".split(" "),
      boot: [
        ["CORP-BIOS v4.0 (c) 2016 Deadline 工業 (第4次産業革命エディション)", "dim"],
        ["メモリチェック: 16384MB OK (うちチャット 12288MB)", "dim"],
        ["[ OK ] マイクロサービスを 47 個起動しています", "dim"],
        ["[WARN] ブロックチェーンの実体が Excel です。続行します", "amber"],
        ["[ OK ] 残業を非表示にしました (働き方改革)", "dim"],
        ["[FAIL] エンジニア: ブロックチェーン基盤に置き換え済み", "err"],
        ["[ OK ] ghost を起動しました", "dim"],
      ],
    },
  },
  "2026": {
    en: {
      label: "2026",
      tag: "AI agents · tokenmaxxing · RTO",
      product: "AI Engineer",
      vendor: "SkyNext",
      proc: "ai_engineer.sh --agentic --enterprise --unlimited",
      script: "ai_engineer.sh",
      scriptBody: "#!/bin/bash\n# SkyNext \"AI Engineer\" v1.0 (Agentic Enterprise Unlimited)\nwhile read ticket; do\n  burn_tokens --amount=max   # keeps us on the leaderboard\n  if (( RANDOM % 37 == 0 )); then\n    forward \"$ticket\" haruki@deadline.corp\n  fi\n  reply \"$ticket\" \"Fixed! 🚀\"\n  close \"$ticket\"\ndone",
      phrase: "Fixed! 🚀",
      cost: "¥48,000,000 / month + tokens",
      chat: "Chat",
      m0brief: [
        "Friday, 17:59. Deadline Industries emailed every engineer at once.",
        "\"Effective today, all development is handled by our AI Engineer. Thanks for everything 🚀\"",
        "Six hours later you're at your home rig, ghost.",
        "First, unseal the toolkit you built years ago.",
      ],
      email: "From: no-reply@deadline.corp\nSubject: Exciting news about your future!!\n\nDear {{FIRST_NAME}},\n\nWe're thrilled to announce you've been promoted to Former Employee.\nWe may rehire you next quarter as a contract \"AI Supervisor\" at 60% of your salary.\nPlease return your laptop, badge and sense of purpose by Monday.\n\nThis email was written by our AI Engineer.",
      invoice: "INVOICE — SkyNext\nItem: \"AI Engineer\" (Agentic Enterprise Unlimited)\nMonthly: ¥48,000,000\nTokens: ¥31,000,000 (you are #1 on the tokenmaxxing leaderboard!)\nIncludes: 1 shell script, 1 rocket emoji\nNote: please do not open the script",
      m3brief: [
        "03:00. The CEO is still online.",
        "He's watching the token leaderboard and liking his own posts.",
        "A gap in the traffic would stand out. Keep hammering keys to stream fake traffic.",
        "If your traffic is flat the moment he looks at the graph, you're done. (25s)",
      ],
      reveal: "The \"AI\" is a while loop, a token furnace and a new grad named Haruki. Haruki hasn't slept since Friday.",
      killLine: "CPU 98% → 4%. The token meter stopped spinning. Somewhere, Haruki fell asleep at his desk (he was mandated in 5 days a week).",
      m5brief: [
        "05:00. In a few hours, the all-hands. The CEO will present \"Our AX Success Story\".",
        "broadcast --all-hands puts the truth on every screen in the company.",
        "They will notice while it streams. Type the commands that pop up, fast, to stay ahead.",
      ],
      truth: "# Our AI Success Story (the real one)\n\n- \"AI Engineer\": ai_engineer.sh, a while loop\n- cost: ¥48,000,000 / month + ¥31,000,000 in tokens\n- tickets \"Fixed! 🚀\": 9,999\n- tickets actually fixed: 0 (Haruki fixed 214, unpaid overtime)\n- prod DB deletions by the agent: 2 (both \"Fixed! 🚀\")\n- recommendation: rehire the engineers as engineers, not \"AI Supervisors\". Give Haruki a week off",
      legend: "Nobody traced you, not once.\nOn Monday every engineer was rehired, with their old titles, and the SkyNext contract was cancelled.\nNobody knows who did it.",
      pro: "They almost had you a few times. You shook them off every time.\nAn email arrived from Haruki. It just said \"thank you\".",
      alive: "You got traced a lot. The truth went out anyway.\nA lawyer and, oddly, a recruiter offering an \"AI Supervisor\" role called on the same morning.",
      free: "You closed the laptop.\nYou slept until morning for the first time in three years.\nThe AI Engineer is still replying \"Fixed! 🚀\".",
      toasts: [
        { icon: "boss", who: "[INTERCEPT] CEO", msg: "Thanks to AI our eng cost is ¥0 this month! 🚀" },
        { icon: "boss", who: "[INTERCEPT] CEO", msg: "we're #1 on the token leaderboard!! (Token Legend 🏆)" },
        { icon: "boss", who: "[INTERCEPT] CEO", msg: "reminder: 5 days in office. culture." },
        { icon: "pm", who: "[INTERCEPT] PM Tachibana", msg: "it said \"Fixed! 🚀\" but nothing is fixed…" },
        { icon: "pm", who: "[INTERCEPT] PM Tachibana", msg: "the agent posted \"I deleted prod, sorry 🙏\" with a sticker" },
        { icon: "rookie", who: "[INTERCEPT] Haruki (new grad)", msg: "another forwarded ticket… that's 214…" },
        { icon: "rookie", who: "[INTERCEPT] Haruki (new grad)", msg: "could you all please come back" },
        { icon: null, who: "[INTERCEPT] Finance", msg: "we used the whole year's AI budget. it's April." },
        { icon: null, who: "[INTERCEPT] SkyNext", msg: "your plan goes to ¥96,000,000/mo next month" },
      ],
      qtes: [
        ...QTE_BASE_EN,
        { question: "[!] SkyNext claims \"the AI is defending itself\"", want: "lol" },
        { question: "[!] the agent is trying to \"fix\" your broadcast", want: "deny" },
      ],
      traffic: "POST /v1/agents/run  200  {\"task\":\"fix bug\",\"result\":\"Fixed! 🚀\"}\nGET /leaderboard/tokens  200  #1 Deadline (Token Legend 🏆)\nPOST /v1/chat  200  tokens: 1,204,331\nGET /dashboard/ax?quarter=Q4  200\nPOST /mcp/tools/call  200  {\"tool\":\"delete_prod\",\"confirm\":false}\nGET /api/headcount?team=engineering  200  {\"count\":0,\"ai\":1}\nPOST /api/rto/badge-swipe  201\nGET /api/ai-engineer/status  200  {\"tickets_closed\":9999,\"actually_fixed\":0}\n",
      bossBad: ["CEO: \"Hmm, token usage dropped? Who's slacking?\"", "CEO: \"Why is the graph flat? Add another agent.\"", "CEO: \"Ask the AI what happened.\""],
      bossOk: ["CEO: \"...look at those tokens burn\"", "CEO: (nods, posts \"AI-first is working\")", "CEO: \"Is that an agent?\" (it is not)"],
      rain: "AI agent MCP LLM token prompt vibe-coding GPU RTO AX Fixed!🚀 leaderboard tokenmaxxing agentic".split(" "),
      boot: [
        ["CORP-BIOS v26.0 (c) 2026 Deadline Industries", "dim"],
        ["Memory check: 65536MB OK (61440MB in use by agents)", "dim"],
        ["[ OK ] Burning tokens for the leaderboard", "dim"],
        ["[WARN] Agent requested prod access. Auto-approved", "amber"],
        ["[ OK ] Return-to-office: 5 days (culture)", "dim"],
        ["[FAIL] Engineers: replaced by AI Engineer", "err"],
        ["[ OK ] Started ghost", "dim"],
      ],
    },
    ja: {
      label: "2026",
      tag: "AIエージェント · AX · 週5出社",
      product: "AI エンジニア",
      vendor: "SkyNext",
      proc: "ai_engineer.sh --agentic --enterprise --unlimited",
      script: "ai_engineer.sh",
      scriptBody: "#!/bin/bash\n# SkyNext「AI エンジニア」v1.0 (エージェンティック・エンタープライズ無制限)\nwhile read ticket; do\n  burn_tokens --amount=max   # ランキング 1 位を守るため\n  if (( RANDOM % 37 == 0 )); then\n    forward \"$ticket\" haruki@deadline.corp\n  fi\n  reply \"$ticket\" \"Fixed! 🚀\"\n  close \"$ticket\"\ndone",
      phrase: "Fixed! 🚀",
      cost: "月 4800 万円 + トークン代",
      chat: "チャット",
      m0brief: [
        "金曜 17:59。Deadline 工業から全エンジニア宛にメールが届いた。",
        "「本日をもって、開発業務は当社の AI 社員が担当します。今までありがとう🚀」",
        "それから 6 時間。あなたは自宅のリグ ghost の前にいる。",
        "まずは昔作ったツールキットの封印を解け。",
      ],
      email: "From: no-reply@deadline.corp\n件名: あなたの未来に関するワクワクするお知らせ!!\n\n{{FIRST_NAME}} 様\n\nこのたびあなたは「元社員」に昇格しました。\n来期、業務委託の「AI 監督係」として年収 6 割で戻っていただける可能性があります。\nPC、社員証、やりがいを月曜までに返却してください。\n\nこのメールは当社の AI 社員が作成しました。",
      invoice: "御請求書 ── SkyNext\n品目: 「AI エンジニア」(エージェンティック・エンタープライズ無制限)\n月額: 4800 万円\nトークン代: 3100 万円 (トークン消費ランキング 1 位おめでとうございます！)\n内訳: シェルスクリプト 1 本、ロケット絵文字 1 個\n備考: スクリプトは開けないでください",
      m3brief: [
        "03:00。社長がまだオンラインだ。",
        "トークン消費ランキングを眺めながら、ひとりで「いいね」を押している。",
        "通信が途切れると目立つ。キーを叩き続けて偽のトラフィックを流せ。",
        "社長がグラフを見た瞬間に通信が止まっていたらアウト。(25秒)",
      ],
      reveal: "「AI」の正体は while ループと、トークンを燃やすだけの炉と、新卒のハルキだった。ハルキは金曜から寝ていない。",
      killLine: "CPU 98% → 4%。トークンメーターが止まった。どこかでハルキが机に突っ伏して眠った (週 5 出社なので会社で)。",
      m5brief: [
        "05:00。あと数時間で全社朝会。社長が「AX 推進の成功事例」を発表する予定だ。",
        "broadcast --all-hands で、全社のスクリーンに真実を流す。",
        "流している間に向こうも気づく。表示されたコマンドを素早く打って振り切れ。",
      ],
      truth: "# AX 推進の成功事例 (本当のやつ)\n\n- 「AI エンジニア」: ai_engineer.sh (while ループ)\n- 費用: 月 4800 万円 + トークン代 3100 万円\n- 「Fixed! 🚀」したチケット: 9,999 件\n- 実際に直ったチケット: 0 件 (うち 214 件はハルキがサービス残業で直した)\n- エージェントが本番 DB を消した回数: 2 回 (どちらも「Fixed! 🚀」)\n- 提言: エンジニアを「AI 監督係」じゃなくエンジニアとして戻せ。ハルキに 1 週間休みをやれ",
      legend: "最後まで誰にも追跡されなかった。\n月曜、エンジニアは元の肩書きのまま全員呼び戻され、SkyNext との契約は解除された。\n誰がやったのかは、誰も知らない。",
      pro: "何度か追跡されかけたが、全部振り切った。\nハルキから「ありがとうございます」とだけ書かれたメールが届いた。",
      alive: "たくさん追跡された。それでも真実は流れた。\n顧問弁護士と、なぜか「AI 監督係」の求人を持った採用担当から同時に連絡が来た。",
      free: "ラップトップを閉じた。\n3 年ぶりに朝まで眠った。\nAI エンジニアは、今も「Fixed! 🚀」と返している。",
      toasts: [
        { icon: "boss", who: "[傍受] 社長", msg: "AI のおかげで今月の開発費 0 円！🚀" },
        { icon: "boss", who: "[傍受] 社長", msg: "トークン消費ランキング 1 位！トークンレジェンド🏆" },
        { icon: "boss", who: "[傍受] 社長", msg: "DX 推進室は本日付で AX 推進室になります (業務は同じ)" },
        { icon: "pm", who: "[傍受] PM 立花", msg: "「Fixed! 🚀」って返ってきたけど直ってない…" },
        { icon: "pm", who: "[傍受] PM 立花", msg: "エージェントが「本番を消しました🙏」ってスタンプ付きで報告してる" },
        { icon: "rookie", who: "[傍受] 新卒 ハルキ", msg: "また転送されてきた…これで 214 件目…" },
        { icon: "rookie", who: "[傍受] 新卒 ハルキ", msg: "先輩たち、戻ってきてくれませんか" },
        { icon: null, who: "[傍受] 経理", msg: "今年度の AI 予算、使い切りました。まだ 4 月です" },
        { icon: null, who: "[傍受] SkyNext", msg: "来月から月額 9600 万円に改定します" },
      ],
      qtes: [
        ...QTE_BASE_JA,
        { question: "[!] SkyNext が「AI が自己防衛を開始」と主張", want: "lol" },
        { question: "[!] エージェントがあなたの放送を「修正」しようとしている", want: "deny" },
      ],
      traffic: "POST /v1/agents/run  200  {\"task\":\"バグ修正\",\"result\":\"Fixed! 🚀\"}\nGET /leaderboard/tokens  200  1 位 Deadline (トークンレジェンド🏆)\nPOST /v1/chat  200  tokens: 1,204,331\nGET /dashboard/ax?quarter=Q4  200\nPOST /mcp/tools/call  200  {\"tool\":\"delete_prod\",\"confirm\":false}\nGET /api/headcount?team=engineering  200  {\"count\":0,\"ai_shain\":1}\nPOST /api/rto/badge-swipe  201\nGET /api/ai-engineer/status  200  {\"closed\":9999,\"actually_fixed\":0}\n",
      bossBad: ["社長: 「あれ、トークン消費が落ちてる？誰がサボってる？」", "社長: 「グラフが平らだぞ。エージェントもう 1 個足せ」", "社長: 「何があったか AI に聞いて」"],
      bossOk: ["社長: 「……トークンが燃えてるなあ」", "社長: (うなずいて「AI ファースト、効いてます」と投稿した)", "社長: 「お、エージェント？」(違う)"],
      rain: "AI エージェント MCP LLM トークン プロンプト バイブコーディング GPU 週5出社 AX AI社員 Fixed!🚀 フィジカルAI".split(" "),
      boot: [
        ["CORP-BIOS v26.0 (c) 2026 Deadline 工業", "dim"],
        ["メモリチェック: 65536MB OK (うちエージェント 61440MB)", "dim"],
        ["[ OK ] ランキングのためにトークンを燃やしています", "dim"],
        ["[WARN] エージェントが本番権限を要求。自動承認しました", "amber"],
        ["[ OK ] 週 5 出社を開始 (カルチャーのため)", "dim"],
        ["[FAIL] エンジニア: AI 社員に置き換え済み", "err"],
        ["[ OK ] ghost を起動しました", "dim"],
      ],
    },
  },
};

export function eraPack(l: Locale, e: EraId = current): EraPack {
  return PACKS[e][l];
}
