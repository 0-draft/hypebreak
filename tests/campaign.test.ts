import { describe, expect, it } from "vitest";
import { en, ja } from "../src/campaign/text";

function shape(o: unknown, p = ""): string[] {
  if (Array.isArray(o)) return [`${p}[${o.length}]`, ...o.flatMap((v, i) => shape(v, `${p}[${i}]`))];
  if (o && typeof o === "object") return Object.entries(o).flatMap(([k, v]) => shape(v, p ? `${p}.${k}` : k));
  return [`${p}:${typeof o}`];
}

describe("campaign text", () => {
  it("ja mirrors en, down to the number of lines in each scene", () => {
    expect(shape(ja).sort()).toEqual(shape(en).sort());
  });

  it("every speaker in a scene has a name", () => {
    const speakers = (t: typeof en) => [...t.c1.lines, ...t.c1.afterShot, t.c1.out].map(([who]) => who);
    for (const t of [en, ja]) for (const who of speakers(t)) expect(Object.keys(t.names)).toContain(who);
  });
});
