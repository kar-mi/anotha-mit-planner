import { describe, expect, test } from "bun:test";
import { isUnusedPrimerCss } from "../scripts/lib/trimPrimerCss.ts";

const primer = "/repo/node_modules/@primer/react/dist/Card/Card-1a2b.css";
const css = ".prc-Card-Root-x1{color:red}.prc-Card-Body-y2{color:blue}";

describe("isUnusedPrimerCss", () => {
  test("drops a Primer component's CSS when none of its classes are in the JS", () => {
    expect(isUnusedPrimerCss(primer, css, `"prc-Button-Root-z3"`)).toBe(true);
    expect(isUnusedPrimerCss(primer.replaceAll("/", "\\"), css, "")).toBe(true);
  });

  test("keeps it when any class is used", () => {
    expect(isUnusedPrimerCss(primer, css, `{Body:"prc-Card-Body-y2"}`)).toBe(false);
  });

  test("keeps files without prc- classes, primitives and the app's own CSS", () => {
    expect(isUnusedPrimerCss(primer, ":root{--a:1}", "")).toBe(false);
    expect(isUnusedPrimerCss("/repo/node_modules/@primer/primitives/dist/css/primitives.css", css, "")).toBe(false);
    expect(isUnusedPrimerCss("/repo/src/components/Field.css", css, "")).toBe(false);
  });
});
