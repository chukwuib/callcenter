// WCAG AA contrast checks for the W.A.R. Room light theme.
// Every text/border combination used by src/pages/WarRoom.tsx must satisfy:
//   - Normal text:    >= 4.5 : 1
//   - Large text:     >= 3.0 : 1   (>=18px regular OR >=14px bold)
//   - Non-text (UI):  >= 3.0 : 1   (borders, focus rings)
//
// The HSL token values below mirror src/index.css :root. Keep them in sync
// when tokens change. If a test fails, either adjust the token or pick a
// different semantic class in WarRoom.tsx — do NOT relax the threshold.
import { describe, expect, it } from "vitest";

type HSL = [number, number, number];

const TOKENS = {
  background:        [0, 0, 100] as HSL,
  foreground:        [228, 25, 3] as HSL,
  card:              [0, 0, 100] as HSL,
  muted:             [210, 20, 96] as HSL,
  mutedForeground:   [215, 14, 46] as HSL,
  primary:           [211, 46, 43] as HSL,
  border:            [214, 20, 92] as HSL,
  borderStrong:      [214, 20, 59] as HSL,
  successAa:         [152, 55, 31] as HSL,
  warningAa:         [36, 80, 33] as HSL,
  destructiveAa:     [0, 72, 48] as HSL,
  // Lighter status hues used as low-alpha badge backgrounds:
  success:           [152, 60, 45] as HSL,
  warning:           [42, 91, 63] as HSL,
  destructive:       [0, 84, 60] as HSL,
};

function hslToRgb([h, s, l]: HSL): [number, number, number] {
  const H = h / 360, S = s / 100, L = l / 100;
  if (S === 0) return [L, L, L];
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = L < 0.5 ? L * (1 + S) : L + S - L * S;
  const p = 2 * L - q;
  return [hue2rgb(p, q, H + 1 / 3), hue2rgb(p, q, H), hue2rgb(p, q, H - 1 / 3)];
}

function relLuminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((c) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4),
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: HSL | [number, number, number], b: HSL | [number, number, number]): number {
  const isHsl = (c: number[]) => c[1] > 1 || c[2] > 1; // saturation/lightness in % > 1
  const ra = isHsl(a as number[]) ? hslToRgb(a as HSL) : (a as [number, number, number]);
  const rb = isHsl(b as number[]) ? hslToRgb(b as HSL) : (b as [number, number, number]);
  const la = relLuminance(ra);
  const lb = relLuminance(rb);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

/** Composite an HSL foreground at given alpha over an HSL background. */
function over(fg: HSL, alpha: number, bg: HSL): [number, number, number] {
  const f = hslToRgb(fg);
  const b = hslToRgb(bg);
  return [0, 1, 2].map((i) => f[i] * alpha + b[i] * (1 - alpha)) as [number, number, number];
}

const AA_NORMAL = 4.5;
const AA_NON_TEXT = 3.0;

describe("W.A.R. Room — WCAG AA contrast", () => {
  describe("Header & footer text on bg-background / bg-card", () => {
    it.each([
      ["foreground",                 TOKENS.foreground],
      ["muted-foreground (labels)",  TOKENS.mutedForeground],
      ["primary (Live calls stat)",  TOKENS.primary],
      ["success-aa (Calm)",          TOKENS.successAa],
      ["warning-aa (At risk)",       TOKENS.warningAa],
      ["destructive-aa (Critical)",  TOKENS.destructiveAa],
    ])("%s on background passes AA normal", (_label, fg) => {
      expect(contrast(fg, TOKENS.background)).toBeGreaterThanOrEqual(AA_NORMAL);
    });
  });

  describe("Idle tile (bg-muted/40 over background)", () => {
    const idleBg = over(TOKENS.muted, 0.4, TOKENS.background);
    it.each([
      ["foreground (agent name)",      TOKENS.foreground],
      ["muted-foreground (idle hint)", TOKENS.mutedForeground],
    ])("%s on idle tile passes AA normal", (_label, fg) => {
      expect(contrast(hslToRgb(fg), idleBg)).toBeGreaterThanOrEqual(AA_NORMAL);
    });

    it("status badge text on bg-muted passes AA normal", () => {
      // Badge uses text-foreground on bg-muted — full-strength foreground
      // is near-black so contrast is comfortable.
      expect(contrast(TOKENS.foreground, TOKENS.muted)).toBeGreaterThanOrEqual(AA_NORMAL);
    });
  });

  describe("Live tile (bg-card)", () => {
    it.each([
      ["foreground (agent name)",        TOKENS.foreground],
      ["muted-foreground (caller num)",  TOKENS.mutedForeground],
    ])("%s on live tile passes AA normal", (_label, fg) => {
      expect(contrast(fg, TOKENS.card)).toBeGreaterThanOrEqual(AA_NORMAL);
    });

    it.each([
      ["success-aa reason",      TOKENS.successAa],
      ["warning-aa reason",      TOKENS.warningAa],
      ["destructive-aa reason",  TOKENS.destructiveAa],
    ])("%s emotion reason text on card passes AA normal", (_label, fg) => {
      expect(contrast(fg, TOKENS.card)).toBeGreaterThanOrEqual(AA_NORMAL);
    });
  });

  describe("Live emotion badges (bg-muted with status text)", () => {
    it.each([
      ["green badge: success-aa",      TOKENS.successAa],
      ["orange badge: warning-aa",     TOKENS.warningAa],
      ["red badge: destructive-aa",    TOKENS.destructiveAa],
    ])("%s text on bg-muted passes AA normal", (_label, fg) => {
      expect(contrast(fg, TOKENS.muted)).toBeGreaterThanOrEqual(AA_NORMAL);
    });
  });

  describe("Avatar initials (white text on hashed gradient)", () => {
    // WarRoom locks the gradient to L=28%/22% at S=65%/70%.
    // Verify white text passes AA for every hue.
    const AVATAR_BASE_L = 28;
    it("white initials pass AA normal for all hues at locked lightness", () => {
      for (let hue = 0; hue < 360; hue += 5) {
        const ratio = contrast([1, 1, 1], hslToRgb([hue, 65, AVATAR_BASE_L]));
        expect(ratio, `hue=${hue}`).toBeGreaterThanOrEqual(AA_NORMAL);
      }
    });
  });

  describe("Borders (non-text, 3:1)", () => {
    it("border-strong on background passes 3:1", () => {
      expect(contrast(TOKENS.borderStrong, TOKENS.background)).toBeGreaterThanOrEqual(AA_NON_TEXT);
    });
    it("border-strong on idle tile (muted/40 over bg) passes 3:1", () => {
      const idleBg = over(TOKENS.muted, 0.4, TOKENS.background);
      expect(contrast(hslToRgb(TOKENS.borderStrong), idleBg)).toBeGreaterThanOrEqual(AA_NON_TEXT);
    });
  });
});
