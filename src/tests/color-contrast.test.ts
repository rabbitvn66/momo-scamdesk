import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

function luminance(hex: string) {
  const rgb = hex.match(/[a-f\d]{2}/gi)!.map((part) => {
    const value = parseInt(part, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}

it("normal text tokens meet WCAG AA on their intended backgrounds", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  const colors = Object.fromEntries([...css.matchAll(/--([\w-]+):\s*(#[\da-f]{6})/gi)].map((match) => [match[1], match[2]]));
  const pairs = [
    ["ink-900", "surface"], ["ink-600", "bg"], ["ink-400", "bg"],
    ["brand-600", "surface"], ["plum-900", "bg"], ["success", "surface"],
    ["warning", "warning-bg"], ["danger", "danger-bg"], ["info", "surface"],
    ["brand-50", "plum-900"], ["brand-50", "brand-700"], ["surface", "plum-900"], ["surface", "brand-700"],
    ["brand-100", "plum-900"], ["brand-100", "brand-700"], ["plum-900", "brand-100"], ["surface", "brand-600"],
  ];
  for (const [foreground, background] of pairs) {
    const values = [luminance(colors[foreground]), luminance(colors[background])].sort((a, b) => b - a);
    const ratio = (values[0] + 0.05) / (values[1] + 0.05);
    expect(ratio, `${foreground}/${background}: ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
  }
});
