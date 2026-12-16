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
  c2: {
    kicker: "03:52",
    title: "THE STAIRS",
    sub: "five floors down",
    lines: [
      ["haruki", "you out? don't touch the elevator. somebody switched it off"],
      ["haruki", "two of them just came into the lobby. flashlights. they're coming up the stairs"],
      ["haruki", "3F has an elevator hall. get off the stairs there and let them go past"],
    ],
    objDown: "Go down the stairs. Stay out of the flashlights.",
    objHide: "3F: get off the stairs. Hide in the elevator hall.",
    passed: [
      ["haruki", "they're past you. they're going to your door"],
      ["haruki", "go. quietly"],
    ],
    lobby: [
      ["haruki", "one more outside the entrance. he keeps calling someone"],
      ["haruki", "the auto door chimes. go while he's on the phone"],
      ["haruki", "my car's at the end of the lot. key's on the front tyre"],
    ],
    objOut: "Get to the car. Move while he's on the phone.",
    seen: "A flashlight found you.",
    huh: "...someone there?",
    chime: "[door chime]",
    knock: "[knocking, upstairs]",
    car: "get in",
    phone: "[on the phone]",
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
  c2: {
    kicker: "03:52",
    title: "階段",
    sub: "5階分、下へ",
    lines: [
      ["haruki", "出たか？ エレベーターは触るな。誰かが止めた"],
      ["haruki", "今ロビーに二人入った。懐中電灯持ってる。階段を上がってくる"],
      ["haruki", "3階にエレベーターホールがある。そこで階段から外れてやり過ごせ"],
    ],
    objDown: "階段を下りろ。懐中電灯の光に入るな。",
    objHide: "3階：階段から出て、エレベーターホールに隠れろ。",
    passed: [
      ["haruki", "通り過ぎた。お前の部屋に向かってる"],
      ["haruki", "行け。静かに"],
    ],
    lobby: [
      ["haruki", "入口の外にもう一人いる。ずっと誰かに電話してる"],
      ["haruki", "自動ドアはチャイムが鳴る。あいつが電話してる間に出ろ"],
      ["haruki", "駐車場の奥に俺の車がある。鍵は前のタイヤの上"],
    ],
    objOut: "車まで行け。あいつが電話している間に動け。",
    seen: "懐中電灯に見つかった。",
    huh: "……誰かいるのか？",
    chime: "［ドアのチャイム］",
    knock: "［上の階でノックの音］",
    car: "乗る",
    phone: "［電話中］",
  },

};

export function S(): Story {
  return locale() === "ja" ? ja : en;
}
