import { locale } from "../i18n";

/** Campaign (3D chapters) text. English is the source; `ja` must have the same shape (tests/campaign.test.ts). */
export const en = {
  names: { haruki: "HARUKI", you: "YOU", cop: "DETECTIVE", tanaka: "TANAKA", ceo: "CEO", guard: "GUARD", pa: "PA" },
  ui: {
    clickToLook: "click to look around",
    paused: "PAUSED",
    pausedMsg: "click anywhere to resume",
    resume: "resume",
    restart: "restart checkpoint",
    skip: "skip this part",
    assistSpeed: (p: number) => `speed ${p}%`,
    assistAim: (on: boolean) => `aim assist ${on ? "on" : "off"}`,
    assistSteer: (on: boolean) => `steering assist ${on ? "on" : "off"}`,
    assistGod: (on: boolean) => `can't die ${on ? "on" : "off"}`,
    subSize: (p: number) => `subtitles ${p}%`,
    dither: (on: boolean) => `dither ${on ? "on" : "off"}`,
    offerSkip: "Stuck? Pause (Esc) to skip this part. It won't be held against you.",
    retry: "R: try again",
    checkpoint: "checkpoint",
    controlsWalk: "WASD move · mouse look · C crouch · E use",
    controlsCrawl: "WASD crawl · mouse look · E use",
  },
  c1: {
    kicker: "03:47",
    title: "THE DOT",
    sub: "somebody wants this to stop",
    buzz: "the phone is buzzing",
    lines: [
      ["haruki", "you still up?"],
      ["haruki", "it was you on prod-api. they know. it's on the incident channel with your home IP"],
      ["haruki", "listen. don't stand up. stay away from the window."],
    ],
    getDown: "GET DOWN",
    afterShot: [
      ["haruki", "was that glass?? are you ok"],
      ["haruki", "they hired 'facility security'. same vendor as the AI. get out of the room"],
      ["haruki", "stay low. move when the dot looks away"],
    ],
    objCrawl: "Crawl to the door. Stay out of the red dot.",
    hit: "The dot found you.",
    tooSlow: "Too slow.",
    door: "open the door",
    out: ["haruki", "good. stairs, not the elevator. i'll stay on the line"],
    cat: "The cat is under the bed. The cat is fine.",
  },
};

export type Story = typeof en;

export const ja: Story = {
  names: { haruki: "ハルキ", you: "自分", cop: "刑事", tanaka: "田中さん", ceo: "社長", guard: "看守", pa: "放送" },
  ui: {
    clickToLook: "クリックで視点操作",
    paused: "一時停止",
    pausedMsg: "クリックで再開",
    resume: "再開",
    restart: "チェックポイントからやり直す",
    skip: "この場面を飛ばす",
    assistSpeed: (p: number) => `速度 ${p}%`,
    assistAim: (on: boolean) => `エイム補助 ${on ? "オン" : "オフ"}`,
    assistSteer: (on: boolean) => `ハンドル補助 ${on ? "オン" : "オフ"}`,
    assistGod: (on: boolean) => `死なない ${on ? "オン" : "オフ"}`,
    subSize: (p: number) => `字幕 ${p}%`,
    dither: (on: boolean) => `ディザ ${on ? "オン" : "オフ"}`,
    offerSkip: "詰まったら Esc で一時停止して、この場面を飛ばせる。ペナルティはない。",
    retry: "R: もう一度",
    checkpoint: "チェックポイント",
    controlsWalk: "WASD 移動 · マウス 視点 · C しゃがむ · E 使う",
    controlsCrawl: "WASD 這う · マウス 視点 · E 使う",
  },
  c1: {
    kicker: "03:47",
    title: "赤い点",
    sub: "誰かがこれを止めたがっている",
    buzz: "スマホが震えている",
    lines: [
      ["haruki", "まだ起きてる？"],
      ["haruki", "prod-api のやつ、お前だろ。バレてる。障害チャンネルにお前の自宅 IP が貼られてる"],
      ["haruki", "いいか、立つな。窓に近づくな"],
    ],
    getDown: "伏せろ",
    afterShot: [
      ["haruki", "今のガラス？？ 大丈夫か"],
      ["haruki", "会社が『施設警備』を雇った。AI と同じベンダーだ。部屋を出ろ"],
      ["haruki", "低く。点がよそを向いたときに動け"],
    ],
    objCrawl: "ドアまで這って行け。赤い点に入るな。",
    hit: "点に捕まった。",
    tooSlow: "遅かった。",
    door: "ドアを開ける",
    out: ["haruki", "よし。エレベーターじゃなく階段だ。電話は切らない"],
    cat: "猫はベッドの下にいる。猫は無事だ。",
  },
};

export function S(): Story {
  return locale() === "ja" ? ja : en;
}
