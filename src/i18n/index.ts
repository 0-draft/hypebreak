import { en } from "./en";
import { ja } from "./ja";

export type Locale = "en" | "ja";
/** A catalog is a tree of strings and string-producing functions; every locale has the same shape as `en`. */
export type Catalog = typeof en;

const CATALOGS: Record<Locale, Catalog> = { en, ja };
const KEY = "loe-locale";

function load(): Locale {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "en" || v === "ja") return v;
  } catch {
    /* storage blocked */
  }
  return "en"; // English by default, Japanese is opt-in
}

let current: Locale = typeof localStorage === "undefined" ? "en" : load();
const listeners = new Set<(l: Locale) => void>();

export function locale(): Locale {
  return current;
}

export function setLocale(l: Locale): void {
  if (l === current) return;
  current = l;
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* ignore */
  }
  if (typeof document !== "undefined") document.documentElement.lang = l;
  for (const f of listeners) f(l);
}

export function onLocale(f: (l: Locale) => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

/** The active catalog. Read it at call time (`T().ui.start`), never cache the sub-objects across a locale switch. */
export function T(l: Locale = current): Catalog {
  return CATALOGS[l];
}
