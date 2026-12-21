// Výpočty pro stránku Finance. Čisté funkce bez závislostí, proto se dají testovat v Node.
//
// Vstupní data:
//   R  = záznamy hodnot  [{id:"YYYY-MM-DD", c:krypto, s:akcie, dc:starý vklad krypto, ds:starý vklad akcie}] seřazené vzestupně
//   Fn = vklady/výběry   [{id, d:"YYYY-MM-DD", a:částka (výběr je záporný), to:"c"|"s"}]
// Klíč k: "t" = celkem, "c" = krypto, "s" = akcie.
import { dn, ad } from "./lib.js";

/* ---------- základ ---------- */

export const val = (x, k) => (k === "t" ? x.c + x.s : x[k]);

// Všechny vklady a výběry v jednom seznamu (včetně starých polí dc/ds přímo u záznamu).
export function flows(R, Fn) {
  const out = [];
  R.forEach(x => {
    if (x.dc) out.push({ d: x.id, a: x.dc, to: "c" });
    if (x.ds) out.push({ d: x.id, a: x.ds, to: "s" });
  });
  return out.concat(Fn);
}

// Součet pohybů v intervalu (from, to], pro klíč k.
export const flowSum = (fl, k, from, to) =>
  fl.filter(q => q.d > from && q.d <= to && (k === "t" || q.to === k)).reduce((a, q) => a + q.a, 0);

/* ---------- výnos metodou Modified Dietz ---------- */

// Výnos mezi posledním záznamem <= from a posledním záznamem <= to.
// Vrací {ch: změna v Kč bez vkladů, p: výnos v %} nebo null, když historie nesahá tak daleko.
export function dietz(R, fl, k, from, to) {
  const A = R.filter(x => x.id <= to), B = R.filter(x => x.id <= from);
  if (!A.length || !B.length) return null;
  const e1 = A[A.length - 1], e0 = B[B.length - 1];
  if (e0.id >= e1.id) return null;
  const t0 = e0.id, D = dn(e1.id) - dn(t0);
  let CF = 0, W = 0;
  for (const q of fl) {
    if (q.d > t0 && q.d <= e1.id && (k === "t" || q.to === k)) {
      CF += q.a;
      W += q.a * (D - (dn(q.d) - dn(t0))) / D; // vklad váží podle toho, jak dlouho byl v portfoliu
    }
  }
  const ch = val(e1, k) - val(e0, k) - CF, base = val(e0, k) + W;
  return { ch, p: base > 0 ? ch / base * 100 : null };
}

/* ---------- index výkonnosti (řetězení výnosů mezi záznamy) ---------- */

// Řada [{d, idx}] začínající na 100. Vklady a výběry se vyčistí, takže index ukazuje čistý výnos.
export function perfIndex(R, fl, k) {
  if (!R.length) return [];
  const out = [{ d: R[0].id, idx: 100 }];
  for (let i = 1; i < R.length; i++) {
    const r = dietz(R, fl, k, R[i - 1].id, R[i].id);
    const step = r && r.p != null ? r.p / 100 : 0;
    out.push({ d: R[i].id, idx: out[i - 1].idx * (1 + step) });
  }
  return out;
}

// Největší propad od vrcholu a aktuální vzdálenost od vrcholu (v %, záporná čísla).
export function drawdown(series) {
  let peak = -Infinity, peakD = null, maxDD = 0, ddFrom = null, ddTo = null;
  for (const p of series) {
    if (p.idx > peak) { peak = p.idx; peakD = p.d; }
    const dd = p.idx / peak - 1;
    if (dd < maxDD) { maxDD = dd; ddFrom = peakD; ddTo = p.d; }
  }
  const last = series[series.length - 1];
  return {
    max: maxDD * 100, from: ddFrom, to: ddTo,
    current: last ? (last.idx / peak - 1) * 100 : 0,
    peakDate: peakD,
  };
}

// Výnosy po měsících [{m:"YYYY-MM", r:%}]. Měsíc se počítá od posledního záznamu předchozího měsíce.
export function monthlyReturns(series) {
  const out = [];
  let prev = null;
  const byMonth = new Map();
  series.forEach(p => byMonth.set(p.d.slice(0, 7), p)); // poslední záznam každého měsíce
  for (const [m, last] of byMonth) {
    const base = prev || series.find(p => p.d.slice(0, 7) === m);
    if (base && base.d !== last.d) out.push({ m, r: (last.idx / base.idx - 1) * 100 });
    prev = last;
  }
  return out;
}

export function bestWorst(months) {
  if (!months.length) return { best: null, worst: null };
  const s = [...months].sort((a, b) => b.r - a.r);
  return { best: s[0], worst: s[s.length - 1] };
}

/* ---------- roční výnos (XIRR) ---------- */

// Peněžní toky z pohledu investora: počáteční hodnota a vklady jdou ven (−), výběry a konečná hodnota dovnitř (+).
// Vrací roční výnos v %, nebo null, když je historie kratší než minDays (číslo by bylo zavádějící).
export function xirr(R, fl, k, minDays = 90) {
  if (R.length < 2) return null;
  const first = R[0], last = R[R.length - 1];
  const span = dn(last.id) - dn(first.id);
  if (span < minDays || val(first, k) <= 0) return null;
  const cf = [{ t: 0, a: -val(first, k) }];
  for (const q of fl) {
    if (q.d > first.id && q.d <= last.id && (k === "t" || q.to === k)) cf.push({ t: dn(q.d) - dn(first.id), a: -q.a });
  }
  cf.push({ t: span, a: val(last, k) });
  const npv = r => cf.reduce((s, c) => s + c.a / Math.pow(1 + r, c.t / 365), 0);
  let lo = -0.99, hi = 20;
  if (npv(lo) * npv(hi) > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (npv(lo) * npv(mid) <= 0) hi = mid; else lo = mid;
  }
  return (lo + hi) / 2 * 100;
}

/* ---------- ostatní přehledy ---------- */

// Podíl krypta a akcií v poslední hodnotě (0–100).
export function allocation(x) {
  const t = x.c + x.s;
  return t > 0 ? { c: x.c / t * 100, s: x.s / t * 100 } : { c: 0, s: 0 };
}

// Čistě vloženo (vklady minus výběry) v daném roce.
export const yearFlow = (fl, k, year) =>
  fl.filter(q => q.d.slice(0, 4) === String(year) && (k === "t" || q.to === k)).reduce((a, q) => a + q.a, 0);

// Zisk/ztráta v Kč bez vkladů za celou historii (hodnota teď − první hodnota − vklady).
export function totalProfit(R, fl, k) {
  if (R.length < 2) return null;
  const f = R[0], l = R[R.length - 1];
  return val(l, k) - val(f, k) - flowSum(fl, k, f.id, l.id);
}

// Cíl: kolik % je splněno a kdy by se při tempu růstu za poslední rok cíl splnil.
// Tempo je růst hodnoty včetně vkladů, proto je to jen hrubý odhad.
export function goalProgress(R, goal) {
  if (!R.length || !(goal > 0)) return null;
  const last = R[R.length - 1], cur = last.c + last.s;
  const res = { pct: cur / goal * 100, remaining: Math.max(0, goal - cur), eta: null, perMonth: null, reached: cur >= goal };
  if (res.reached || R.length < 2) return res;
  const cutoff = dn(last.id) - 365;
  const ref = [...R].reverse().find(x => dn(x.id) <= cutoff) || R[0];
  const days = dn(last.id) - dn(ref.id);
  if (days < 60) return res;
  const perDay = (cur - (ref.c + ref.s)) / days;
  res.perMonth = perDay * 30.4;
  if (perDay > 0) res.eta = ad(last.id, Math.ceil(res.remaining / perDay));
  return res;
}

/* ---------- data pro graf ---------- */

export const RANGES = { week: 7, month: 30, year: 365, all: 99999 };

// Vybere záznamy pro zobrazené období. "ytd" = od 1. ledna posledního záznamu.
export function chartPoints(R, range) {
  if (!R.length) return [];
  const last = R[R.length - 1].id;
  if (range === "ytd") return R.filter(x => x.id >= last.slice(0, 4) + "-01-01");
  return R.filter(x => dn(x.id) >= dn(last) - (RANGES[range] ?? 30));
}

// Řady pro tři čáry. mode "val" = hodnota, "pnl" = zisk/ztráta bez vkladů od začátku období.
export function chartSeries(pts, fl, mode) {
  return ["t", "c", "s"].map(k => ({
    k,
    pts: pts.map(x => ({
      d: x.id,
      v: mode === "val" ? val(x, k) : val(x, k) - val(pts[0], k) - flowSum(fl, k, pts[0].id, x.id),
    })),
  }));
}

// "Hezké" hodnoty na osu: n až n+2 kroků po 1, 2, 2,5 nebo 5 × 10^x.
export function niceTicks(min, max, n = 4) {
  if (!isFinite(min) || !isFinite(max)) return [];
  if (max === min) { max = min + 1; }
  const raw = (max - min) / n, pow = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / pow;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pow;
  const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) out.push(Math.round(v / step * 1e6) / 1e6 * step);
  return out;
}

/* ---------- formátování ---------- */

const nf = new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 1 });

export const kc = v => nf.format(Math.round(v)).replace("−", "-") + " Kč";
export const kcSigned = v => (v >= 0 ? "+" : "−") + kc(Math.abs(v));
export const pc = v => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(1).replace(".", ",") + " %";
export const pcPlain = v => Math.abs(v).toFixed(1).replace(".", ",") + " %";

// Krátký tvar na osu: 850 tis., 1,2 mil.
export function kcShort(v) {
  const a = Math.abs(v), s = v < 0 ? "−" : "";
  if (a >= 1e6) return s + nf1.format(a / 1e6) + " mil.";
  if (a >= 1e4) return s + nf.format(Math.round(a / 1e3)) + " tis.";
  if (a >= 1e3) return s + nf1.format(a / 1e3) + " tis.";
  return s + nf.format(Math.round(a));
}

// Text z formuláře -> číslo ("1 234,5" -> 1234.5), nebo null
export function parseNum(v) {
  const n = parseFloat(String(v).replace(/\s/g, "").replace(",", "."));
  return isNaN(n) ? null : n;
}

// "2025-03-07" -> "7. 3. 25"
export const shortDate = s =>
  new Date(s + "T12:00:00").toLocaleDateString("cs-CZ", { day: "numeric", month: "numeric", year: "2-digit" });

const MONTHS = ["leden", "únor", "březen", "duben", "květen", "červen", "červenec", "srpen", "září", "říjen", "listopad", "prosinec"];
export const monthName = m => MONTHS[+m.slice(5, 7) - 1] + " " + m.slice(0, 4);

/* ---------- export ---------- */

// CSV pro Excel v češtině: středník, desetinná čárka, BOM na začátku.
export function toCsv(R, Fn) {
  const n = v => String(v).replace(".", ",");
  const rows = [["typ", "datum", "krypto", "akcie", "celkem", "vklad_vyber", "kam"]];
  R.forEach(x => rows.push(["hodnota", x.id, n(x.c), n(x.s), n(x.c + x.s), "", ""]));
  flows(R, Fn).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0))
    .forEach(q => rows.push(["pohyb", q.d, "", "", "", n(q.a), q.to === "c" ? "krypto" : "akcie"]));
  return "\ufeff" + rows.map(r => r.join(";")).join("\r\n");
}
