import { TextStyle, type TextStyleOptions } from "pixi.js";
import { era, PALETTE } from "../game/era";
import type { LineStyle } from "../game/types";

export const C = {
  bg: 0x040705,
  g: 0x33ff66,
  g2: 0x1fae47,
  g3: 0x0d4a1f,
  g4: 0x082a12,
  amber: 0xffb000,
  red: 0xff3b3b,
  cyan: 0x5fe6ff,
  ink: 0x061008,
};
// each era has its own phosphor; the palette is fixed for the session (switching eras reloads)
Object.assign(C, PALETTE[era()]);

export const FONT_MONO = ["JetBrains Mono", "DotGothic16", "Menlo", "monospace"];
export const FONT_DOT = ["DotGothic16", "JetBrains Mono", "monospace"];

export const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

export function mono(size: number, fill: number, extra: TextStyleOptions = {}): TextStyle {
  return new TextStyle({ fontFamily: FONT_MONO, fontSize: size, fill, lineHeight: Math.round(size * 1.5), ...extra });
}
export function dot(size: number, fill: number, extra: TextStyleOptions = {}): TextStyle {
  return new TextStyle({ fontFamily: FONT_DOT, fontSize: size, fill, lineHeight: Math.round(size * 1.25), ...extra });
}

export const LINE_COLOR: Record<LineStyle, number> = {
  normal: C.g,
  dim: C.g2,
  amber: C.amber,
  err: C.red,
  cyan: C.cyan,
  inv: C.ink,
  ascii: C.g2,
};

/** Optional art dropped into src/assets/*.png by the user (see assets/PROMPTS.md). Missing files are simply absent. */
export const ART_URLS: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob("../assets/*.png", { eager: true, query: "?url", import: "default" }) as Record<string, string>).map(
    ([path, url]) => [path.replace(/^.*\/(.+)\.png$/, "$1"), url],
  ),
);
