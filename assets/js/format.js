// Site-wide number formatting.
//
// One rule everywhere (decided 2026-12-11): TWO SIGNIFICANT FIGURES — 0.052, 0.74, 1.5,
// 9.4, 39, 120, 1,200. Until then it was decimals by tier (>= 10 whole, 1-10 one decimal,
// < 1 two decimals), which agrees between 0.1 and 100 and differs outside it: that rule
// printed 0.05 for 0.052 and 1,284 for what is now 1,300.
//
// One exception, chosen the same day: a level in CENTIMETRES keeps whole centimetres. At two
// significant figures every height is 150-190 in steps of ten, and Nigeria's height row
// would read 170 today, 170 in 2050 and 170 at its end point. A caller passes the
// indicator's metadata (anything with a `unit`) for the exception to apply. A gain in cm is
// under 100 and gets two significant figures like everything else.
//
// Data files store 4 significant figures; this decides what a reader sees.

const WHOLE_UNITS = new Set(["cm"]);

// The number a reader will see, before it is formatted. Exported so a tick generator can
// refuse a step whose ticks would print as something else (162.5 printing as "160").
export function rounded(v, meta) {
  if (v === 0) return 0;
  if (WHOLE_UNITS.has(meta?.unit) && Math.abs(v) >= 100) return Math.round(v);
  return Number(v.toPrecision(2));
}

export const printsExactly = (v, meta) =>
  v === 0 || Math.abs(v - rounded(v, meta)) <= 1e-9 * Math.abs(v);

export function num(v, meta) {
  if (v == null || !Number.isFinite(v)) return "–";
  // Exact zero is a goalpost, not a measurement — "0.0" reads as false precision.
  if (v === 0) return "0";
  const r = rounded(v, meta);
  // Enough decimals to show the second significant figure, so a significant trailing zero
  // stays (0.90, 1.0). Read off the rounded value's exponent rather than Math.log10, which
  // is inexact at powers of ten — and off the ROUNDED value, so 9.96 becomes "10", not "10.0".
  const e = Number(r.toExponential().split("e")[1]);
  const d = Math.max(0, 1 - e);
  return r.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
}

// A share as a percentage. Just under a status threshold (50%, 25%), two significant figures
// would print the threshold itself (49.6% as "50%") beside a verdict of "Partial", so such a
// value prints as "<50%" (from the Compass review version 1.0.0, ADR-054).
export function pct(v) {
  if (v == null || !Number.isFinite(v)) return "–";
  const p = num(v * 100);
  for (const t of [0.5, 0.25]) if (v < t && p === num(t * 100)) return `<${p}%`;
  return `${p}%`;
}

// "Neonatal mortality, per 1,000 live births" — the full name a reader needs,
// including the scale, rather than an abbreviation.
export const fullName = (meta) => `${meta.label}, ${meta.unit}`;
