[English](README.md) | [日本語](README.ja.md)

# HYPEBREAK

会社はあなたを、その年の流行りモノに置き換えた。裏口から戻って、その正体を全社に暴け。

![HYPEBREAK: ネットワークを scan して gateway の署名を突破するところ](docs/hero.gif)

**[▶ 今すぐ遊ぶ](https://0-draft.github.io/hypebreak/)** ── ブラウザで動く。PC でもスマホでも。既定は英語、タイトル画面で日本語に切り替えられる。

## これは何？

偽物の端末で遊ぶ、皮肉たっぷりのハッカーゲーム。あなたは Deadline 工業のエンジニアだったが、社長がチームごと「中身を誰も見ていない製品」に置き換えた。今夜、自宅のリグ `ghost` から中継を経由し、gateway を突破して、その製品の正体を突き止め、朝の全社朝会までに全社の画面へ真実を流す。

年代を選ぶと、流行りモノも変わる。

| 年代 | あなたを置き換えたもの |
| --- | --- |
| 1999 | Y2K 完全対応スイート |
| 2008 | Web 2.0 シナジープラットフォーム |
| 2016 | ブロックチェーン IoT ビッグデータ基盤 |
| 2026 | AI エンジニア |

ゲームに出てくる会社・ホスト・ツール・人物はすべて架空。「ハッキング」は、世界の中に仕込まれた手がかりを使って解くパズルで、現実の手口ではない。

## 遊び方

- コマンドを打つ。`help` で一覧が出る。端末の下のボタンはショートカット。
- 全部読む。引き継ぎ資料、チャットログ、猫の誕生日がパスワードになる。
- TRACE を見る。他人のマシンの中にいる間は上がり続け、100% で追跡完了、そのミッションをやり直し。
- `bounce` で TRACE を下げ、`jam` でしばらく傍受メッセージを止める。
- 全 6 ミッション、20 分くらい。エンディングは 4 つ。
- `help` に載っていないコマンドもある。指が覚えているものを打ってみること。見つけたシークレットの数はエンディング画面に出る。
- ターミナルは焼き込みライティングの 3D の部屋の机の上にある。ミッション 4 のあと夜がおかしくなり、ゲームは机を離れる。一人称で歩き、這い、隠れて進むチャプターになる ([docs/campaign.md](docs/campaign.md))。

## 操作

| キー | 動作 |
| --- | --- |
| `Enter` | コマンド実行 / 開始 / 次へ |
| `Tab` | コマンド・ファイル・ホストの補完 |
| `→` | カーソルの後ろに薄く出ている候補を確定 |
| `↑` `↓` | コマンド履歴 |
| ドラッグ / ダブルクリック / トリプルクリック | 出力の文字を選択 (範囲 / 単語 / 1 行) |
| `⌘C` / `Ctrl+C` | 選択した文字をコピー |
| `Ctrl+C` / `Ctrl+L` | 何も選択していないとき: 入力行の取り消し / 画面クリア |
| `1` – `4` | 年代を選ぶ (タイトル画面) |
| `L` | 英語 / 日本語の切り替え (タイトル画面) |
| 任意のキー / タップ | ブリーフィングを飛ばす、ミッション 3 でトラフィックを流す |

3D のチャプターでは:

| キー | 動作 |
| --- | --- |
| クリック | マウスを捕まえて視点操作 |
| `W` `A` `S` `D` | 移動 |
| `←` `→` | マウスなしで向きを変える |
| `C` | しゃがむ / 伏せる |
| `Shift` | 走る |
| `E` | 使う (ドア、車) |
| `R` | 最後のチェックポイントからやり直す |
| `Esc` | 一時停止: 再開、やり直し、この場面を飛ばす、速度、字幕などのアシスト |

スマホは画面をタップするとキーボードが出る。入力中はターミナル下のボタン列が候補に変わるので、タップすると入力欄に入る。

## ローカルで動かす

Node.js 22 以上が要る。

```sh
npm ci
npm run dev
```

URL に `?m=N` を付けるとミッション N (0–5) から始まる。`?ch=c1` (`c2` なども。`&cp=N` でチェックポイント指定) で 3D のチャプターに直接入り、`?classic` で 3D の部屋を切る。

| コマンド | 内容 |
| --- | --- |
| `npm run build` | 型チェックして `dist/` にビルド |
| `npm run preview` | ビルド結果を配信 |
| `npm test` | エンジンのテスト (Vitest) |
| `npm run e2e` | 実キーボード入力で全編を通しプレイ、PC とスマホ (Playwright) |
| `E2E_BASE_URL=https://0-draft.github.io/hypebreak/ npm run e2e` | 同じ通しプレイを公開中のサイトに対して回す |
| `npm run lint` | oxlint |
| `npm run hero` | `docs/hero.gif` を撮り直す (ffmpeg が要る) |
| `scripts/build-3d.sh` | 年代ごとの部屋を Blender でモデリングして焼き、`public/3d/<era>/` に書き出す |
| `scripts/build-level.sh building` | チャプターのレベルをモデリングして焼き、`public/3d/levels/<level>/` に書き出す |

Blender のスクリプトは Blender 5 と Cycles 用の GPU が要る。焼いた結果はコミット済みなので、ゲーム自体は Node だけで動く。

## デプロイ

`.github/workflows/pages.yml` が `main` への push ごとに lint・テスト・ビルドして、`dist/` を GitHub Pages に出す。最初に一度だけ Settings → Pages → Source を「GitHub Actions」にする。アセットのパスは相対 (`base: "./"`) なので、どのサブパスでも動く。

## 技術スタック

- [Vite](https://vite.dev/) 8、TypeScript 7
- [PixiJS](https://pixijs.com/) 8 と [pixi-filters](https://github.com/pixijs/filters) (CRT、ブルーム、RGB ずれ、グリッチ)
- [GSAP](https://gsap.com/) (トゥイーン)
- [three.js](https://threejs.org/) と [postprocessing](https://github.com/pmndrs/postprocessing) (3D の部屋とチャプター)、[Rapier](https://rapier.rs/) (当たり判定とキャラクターコントローラ)
- [Blender](https://www.blender.org/) 5 を Python で操作: モデルは全部コードで作り、Cycles でアルベドと 3 グループのライトマップに焼いて、[glTF Transform](https://gltf-transform.dev/) (meshopt) と WebP で詰める
- Web Audio で効果音を合成 (音声ファイルなし)
- [Vitest](https://vitest.dev/)、[Playwright](https://playwright.dev/)

## ディレクトリ構成

```text
src/
  game/     エンジン (描画なし): コマンド、フェーズ、タイマー、ミッション、年代パック、隠しコマンド
  render/   PixiJS の描画: 端末、HUD、ネットワーク図、オーバーレイ、タイトル、ポストエフェクト
  i18n/     UI とコマンドの文言。en.ts が原本、ja.ts は同じ形
  audio/    合成した効果音
  view3d/   3D の部屋: 焼き込みマテリアル、街、カラーグレード、画面への描画
  engine/   3D チャプターのエンジン: 入力、物理、一人称移動、HUD、合成音、レベル読み込み、マネキン
  campaign/ チャプター本体と、その進行役 (チェックポイント、リトライ、スキップ、アシスト) と文言
  main.ts   エンジンのイベントを描画につなぎ、入力を処理する
scripts/blender/  Blender のモデルとベイク
tests/      エンジンのテスト
e2e/        ブラウザでの通しプレイ
```

エンジンはコマンドを受けて型付きのイベントを出すだけで、描画側はそれを聞くだけ。ミッションの骨格は `src/game/missions.ts`、年代ごとの文言 (製品、傍受メッセージ、エンディング) は `src/game/era.ts` にある。

## 翻訳

原本は英語。`src/i18n/ja.ts` は `src/i18n/en.ts` と同じ形にする。`src/game/era.ts` の年代パックも `en` と `ja` を持つ。キーがずれるとテストが落ちる。ネタは直訳せず、言語ごとに書き直している。

## クレジット

- フォント: [DotGothic16](https://fonts.google.com/specimen/DotGothic16) と [JetBrains Mono](https://www.jetbrains.com/lp/mono/)。どちらも SIL Open Font License で、Google Fonts から読み込む。
- キャラクターの絵は任意で `src/assets/` に置く。プロンプトは [assets/PROMPTS.md](assets/PROMPTS.md)。無ければ ASCII アートで動く。
- 人物: Quaternius の [Ultimate Animated Character Pack](https://quaternius.com/packs/ultimatedanimatedcharacter.html) (CC0 1.0) の体を、リグを付け替えて色を変えて使っている。出典は [public/3d/people/LICENSE.md](public/3d/people/LICENSE.md)。車・レベル・部屋は `scripts/blender/` のコードでモデリングしている。
- 設計メモと参考にしたゲーム・リポジトリ: [docs/research.md](docs/research.md)

## ライセンス

[MIT](LICENSE)。GSAP は独自の[ライセンス](https://gsap.com/standard-license/)で配布されている。
