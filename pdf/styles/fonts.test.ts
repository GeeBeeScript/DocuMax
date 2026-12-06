import { describe, expect, it } from "vitest";
import { footerFontCss, headerFontCss, reportFontCss } from "./fonts";

const faces = (css: string) => css.match(/@font-face\{[^}]+\}/g) ?? [];

describe("embedded PDF fonts", () => {
  it("embeds every report face as a woff2 data URI with a unicode-range", () => {
    const report = faces(reportFontCss());
    expect(report).toHaveLength(6); // body 400 + 700, display 800; latin + latin-ext each
    for (const face of report) {
      expect(face).toMatch(/src:url\(data:font\/woff2;base64,[A-Za-z0-9+/=]{1000,}\)/);
      expect(face).toMatch(/unicode-range:U\+/);
    }
    expect(reportFontCss()).toContain('font-family:"DocuMax Display";font-style:normal;font-weight:800');
  });

  it("keeps the per-page header and footer templates small", () => {
    expect(faces(headerFontCss())).toHaveLength(2);
    expect(faces(footerFontCss())).toHaveLength(1);
    expect(headerFontCss().length + footerFontCss().length).toBeLessThan(80_000);
  });
});
