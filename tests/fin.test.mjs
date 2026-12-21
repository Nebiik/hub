import test from "node:test";
import assert from "node:assert/strict";
import {
  val, flows, flowSum, dietz, perfIndex, drawdown, monthlyReturns, bestWorst, xirr,
  allocation, yearFlow, totalProfit, goalProgress, chartPoints, chartSeries, niceTicks,
  kc, kcShort, pc, parseNum, toCsv,
} from "../fin.js";

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, a + " != " + b);
const rec = (id, c, s = 0, extra = {}) => ({ id, c, s, dc: 0, ds: 0, ...extra });

test("flows: spojí staré dc/ds a nové vklady", () => {
  const R = [rec("2025-01-01", 10, 0, { dc: 5 }), rec("2025-02-01", 20, 0, { ds: 7 })];
  const Fn = [{ id: "x", d: "2025-01-15", a: -3, to: "s" }];
  const f = flows(R, Fn);
  assert.equal(f.length, 3);
  assert.equal(flowSum(f, "t", "2024-12-31", "2025-12-31"), 5 + 7 - 3);
  assert.equal(flowSum(f, "c", "2024-12-31", "2025-12-31"), 5);
});

test("dietz: vklad uprostřed období se váží polovinou", () => {
  const R = [rec("2025-01-01", 600, 400), rec("2025-01-31", 700, 400)];
  const fl = [{ d: "2025-01-16", a: 50, to: "c" }];
  const r = dietz(R, fl, "t", "2025-01-01", "2025-01-31");
  near(r.ch, 50);
  near(r.p, 50 / 1025 * 100);
});

test("dietz: bez dostatečné historie vrací null", () => {
  const R = [rec("2025-01-10", 100)];
  assert.equal(dietz(R, [], "t", "2025-01-01", "2025-01-31"), null);
  assert.equal(dietz(R, [], "t", "2025-01-10", "2025-01-10"), null);
});

test("dietz: samostatně krypto a akcie", () => {
  const R = [rec("2025-01-01", 100, 100), rec("2025-01-31", 150, 90)];
  near(dietz(R, [], "c", "2025-01-01", "2025-01-31").p, 50);
  near(dietz(R, [], "s", "2025-01-01", "2025-01-31").p, -10);
});

test("perfIndex: vklady index nehýbou", () => {
  // hodnota vzroste jen kvůli vkladu, výnos je 0
  const R = [rec("2025-01-01", 1000), rec("2025-01-11", 1500)];
  const fl = [{ d: "2025-01-11", a: 500, to: "c" }];
  const s = perfIndex(R, fl, "t");
  near(s[1].idx, 100);
});

test("perfIndex: řetězení výnosů", () => {
  const R = [rec("2025-01-01", 100), rec("2025-01-02", 110), rec("2025-01-03", 99)];
  const s = perfIndex(R, [], "t");
  near(s[1].idx, 110);
  near(s[2].idx, 99);
});

test("drawdown: největší propad a aktuální vzdálenost od maxima", () => {
  const s = [100, 120, 90, 110].map((idx, i) => ({ d: "2025-01-0" + (i + 1), idx }));
  const d = drawdown(s);
  near(d.max, -25);
  assert.equal(d.from, "2025-01-02");
  assert.equal(d.to, "2025-01-03");
  near(d.current, (110 / 120 - 1) * 100);
  near(drawdown([{ d: "2025-01-01", idx: 100 }, { d: "2025-01-02", idx: 105 }]).max, 0);
});

test("monthlyReturns a bestWorst", () => {
  const s = [
    { d: "2025-01-05", idx: 100 }, { d: "2025-01-31", idx: 110 },
    { d: "2025-02-28", idx: 99 }, { d: "2025-03-31", idx: 118.8 },
  ];
  const m = monthlyReturns(s);
  assert.deepEqual(m.map(x => x.m), ["2025-01", "2025-02", "2025-03"]);
  near(m[0].r, 10);
  near(m[1].r, -10);
  near(m[2].r, 20);
  const bw = bestWorst(m);
  assert.equal(bw.best.m, "2025-03");
  assert.equal(bw.worst.m, "2025-02");
  assert.deepEqual(bestWorst([]), { best: null, worst: null });
});

test("xirr: 21 % za rok bez vkladů", () => {
  const R = [rec("2025-01-01", 1000), rec("2026-01-01", 1210)];
  near(xirr(R, [], "t"), 21, 1e-3);
});

test("xirr: vklad se započítá", () => {
  // 1000 na začátku, v půlce roku vklad 1000, na konci 2310: výnos 10 % za půl roku -> přibližně 21 % ročně
  const R = [rec("2025-01-01", 1000), rec("2026-01-01", 2310)];
  const fl = [{ d: "2025-07-02", a: 1000, to: "c" }];
  const x = xirr(R, fl, "t");
  assert.ok(x > 20 && x < 24, String(x));
});

test("xirr: krátká historie vrací null", () => {
  assert.equal(xirr([rec("2025-01-01", 100), rec("2025-02-01", 110)], [], "t"), null);
  assert.equal(xirr([rec("2025-01-01", 100)], [], "t"), null);
});

test("allocation, yearFlow, totalProfit", () => {
  const a = allocation(rec("2025-01-01", 750, 250));
  near(a.c, 75); near(a.s, 25);
  assert.deepEqual(allocation(rec("2025-01-01", 0, 0)), { c: 0, s: 0 });
  const fl = [{ d: "2024-12-31", a: 100, to: "c" }, { d: "2025-03-01", a: 300, to: "c" }, { d: "2025-06-01", a: -50, to: "s" }];
  assert.equal(yearFlow(fl, "t", 2025), 250);
  assert.equal(yearFlow(fl, "c", 2025), 300);
  const R = [rec("2025-01-01", 1000), rec("2025-12-01", 1500)];
  assert.equal(totalProfit(R, [{ d: "2025-06-01", a: 300, to: "c" }], "t"), 200);
  assert.equal(totalProfit([rec("2025-01-01", 1)], [], "t"), null);
});

test("goalProgress: procento, zbývá a odhad data", () => {
  const R = [rec("2025-01-01", 0, 1000), rec("2026-01-01", 0, 2000)];
  const g = goalProgress(R, 4000);
  near(g.pct, 50);
  assert.equal(g.remaining, 2000);
  assert.equal(g.eta, "2028-01-01"); // 1000 Kč za rok, zbývá 2000 -> za dva roky
  assert.equal(goalProgress(R, 1500).reached, true);
  assert.equal(goalProgress(R, 0), null);
  assert.equal(goalProgress([rec("2025-01-01", 1, 1)], 100).eta, null);
});

test("goalProgress: klesající hodnota nemá odhad data", () => {
  const R = [rec("2025-01-01", 2000), rec("2025-12-01", 1000)];
  assert.equal(goalProgress(R, 5000).eta, null);
});

test("chartPoints: období", () => {
  const R = [rec("2024-06-01", 1), rec("2025-01-05", 1), rec("2025-02-01", 1), rec("2025-03-01", 1)];
  assert.equal(chartPoints(R, "ytd").length, 3);
  assert.equal(chartPoints(R, "month").length, 2); // posledních 30 dní od 1. 3.
  assert.equal(chartPoints(R, "all").length, 4);
  assert.deepEqual(chartPoints([], "all"), []);
});

test("chartSeries: zisk bez vkladů", () => {
  const pts = [rec("2025-01-01", 100, 100), rec("2025-01-10", 250, 100)];
  const fl = [{ d: "2025-01-05", a: 100, to: "c" }];
  const [t, c, s] = chartSeries(pts, fl, "pnl");
  assert.equal(t.pts[1].v, 50);
  assert.equal(c.pts[1].v, 50);
  assert.equal(s.pts[1].v, 0);
  assert.equal(chartSeries(pts, fl, "val")[0].pts[1].v, 350);
});

test("niceTicks", () => {
  assert.deepEqual(niceTicks(0, 1000, 4), [0, 250, 500, 750, 1000]);
  assert.deepEqual(niceTicks(0, 100, 4), [0, 25, 50, 75, 100]);
  const t = niceTicks(1234, 1789, 4);
  assert.ok(t.length >= 2 && t[0] >= 1234 && t[t.length - 1] <= 1789);
  assert.ok(niceTicks(5, 5).length >= 1);
});

test("formátování", () => {
  assert.equal(kcShort(850), "850");
  assert.equal(kcShort(1500), "1,5 tis.");
  assert.equal(kcShort(85000), "85 tis.");
  assert.equal(kcShort(1250000), "1,3 mil.");
  assert.equal(kcShort(-2000000), "−2 mil.");
  assert.equal(pc(5), "+5,0 %");
  assert.equal(pc(-1.26), "−1,3 %");
  assert.ok(kc(1234567).endsWith("Kč") && kc(1234567).replace(/\s/g, "") === "1234567Kč");
  assert.equal(parseNum("1 234,5"), 1234.5);
  assert.equal(parseNum("abc"), null);
});

test("toCsv: hlavička, BOM, desetinná čárka, řazení", () => {
  const R = [rec("2025-01-01", 100.5, 50)];
  const csv = toCsv(R, [{ id: "1", d: "2025-01-02", a: -20, to: "s" }]);
  assert.ok(csv.startsWith("\ufefftyp;datum"));
  const lines = csv.slice(1).split("\r\n");
  assert.equal(lines[1], "hodnota;2025-01-01;100,5;50;150,5;;");
  assert.equal(lines[2], "pohyb;2025-01-02;;;;-20;akcie");
});
