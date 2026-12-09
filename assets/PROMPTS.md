# 画像素材プロンプト (Gemini 用)

生成した画像は `src/assets/` に下のファイル名で置く (Vite がビルド時に拾う)。置かなくてもゲームは ASCII アートで動く。年代ごとの色はゲーム側で付くので、素材は緑 1 色で作れば全年代で使える。

## 共通スタイル (全プロンプトの末尾に付ける)

```text
Style: 1-bit dithered pixel art, ordered Bayer dithering, single phosphor-green color (#33ff66) on pure black background, like an image displayed on an old green CRT monitor. High contrast, no gradients other than dithering, no text, no letters, no logos, no watermark. Square pixels clearly visible.
```

## ファイル一覧

| ファイル | サイズ | 使う場所 |
| --- | --- | --- |
| `title.png` | 1600x900 | タイトル画面の背景 |
| `boss.png` | 512x512 | 社長 (MISSION 3 でダッシュボードを監視している) |
| `pm.png` | 512x512 | PM (傍受メッセージのアイコン) |
| `rookie.png` | 512x512 | 新卒のハルキ (「AI」の中の人) |
| `mochi.png` | 512x512 | 田中さんの猫もち (MISSION 2 の手がかり) |

前に作った `boss.png` / `pm.png` / `rookie.png` / `mochi.png` はそのまま使える。作り直すのは `title.png` だけでいい (前のはオフィスの絵なので、自宅で侵入している絵に変える)。

## プロンプト

### title.png

```text
A lone hacker in a hoodie seen from behind, sitting in a dark small apartment at night, face lit only by three monitors showing a network map and scrolling terminal text, a cat sleeping next to the keyboard, through the window the distant glowing tower of a corporate office building. Wide cinematic composition, subject on the left third, lots of black negative space on the right for a title.
```

### boss.png

```text
Portrait of a middle-aged company CEO standing with arms crossed, looming slightly over the viewer from a low angle, expensive casual jacket over a t-shirt, smartwatch, smug expressionless face lit from below by a dashboard screen, shoulders up to the top of the frame. Bust shot, centered, plain black background.
```

### pm.png

```text
Portrait of a cheerful young project manager holding an open laptop toward the viewer, wide polite smile that feels slightly too bright, one hand raised as if saying "excuse me, do you have a minute?". Bust shot, centered, plain black background.
```

### rookie.png

```text
Portrait of an exhausted new graduate software engineer in a hoodie with a headset, dark circles under his eyes, typing frantically with a stack of printed tickets beside him, as if he is secretly doing the work of a machine. Bust shot, centered, plain black background.
```

### mochi.png

```text
A round fluffy cat with a smug face sitting on a mechanical keyboard, looking straight at the viewer, tail curled around its paws. Centered, plain black background.
```
