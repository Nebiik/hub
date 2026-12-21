import test from "node:test";
import assert from "node:assert/strict";
import { dn, ad, occ, hols, hash, eventId, tokHash, parseIcs, prague, weatherCode, plural, esc, heroHtml } from "../lib.js";

test("datum: dn a ad", () => {
  assert.equal(dn("1970-01-02"), 1);
  assert.equal(ad("2024-02-28", 1), "2024-02-29");
  assert.equal(ad("2025-03-01", -1), "2025-02-28");
  assert.equal(ad("2025-12-31", 1), "2026-01-01");
});

test("hash: musí být stabilní, ID v databázi na něm stojí", () => {
  assert.equal(hash("abc"), "375fut3");
  assert.equal(eventId("a@b"), "i375f523");
  assert.equal(tokHash("tok"), "t375ph13");
});

test("occ: jednorázová událost", () => {
  const e = { date: "2025-05-10", type: "meet" };
  assert.ok(occ(e, "2025-05-10"));
  assert.ok(!occ(e, "2025-05-11"));
  assert.ok(!occ(e, "2025-05-09"));
});

test("occ: týdenní, měsíční, denní opakování", () => {
  const w = { date: "2025-01-06", rep: "w" }; // pondělí
  assert.ok(occ(w, "2025-01-13"));
  assert.ok(!occ(w, "2025-01-14"));
  assert.ok(!occ(w, "2025-01-05")); // před začátkem
  const m = { date: "2025-01-15", rep: "m" };
  assert.ok(occ(m, "2025-07-15"));
  assert.ok(!occ(m, "2025-07-16"));
  assert.ok(occ({ date: "2025-01-01", rep: "d" }, "2030-06-06"));
});

test("occ: until ukončí opakování", () => {
  const e = { date: "2025-01-06", rep: "w", until: "2025-01-20" };
  assert.ok(occ(e, "2025-01-20"));
  assert.ok(!occ(e, "2025-01-27"));
});

test("occ: narozeniny a svátky se opakují ročně i bez rep", () => {
  assert.ok(occ({ date: "1990-03-04", type: "bday" }, "2031-03-04"));
  assert.ok(!occ({ date: "1990-03-04", type: "bday" }, "2031-03-05"));
  assert.ok(occ({ date: "2020-11-30", type: "nday" }, "2026-11-30"));
});

test("occ: událost na víc dní", () => {
  const e = { date: "2025-06-01", end: "2025-06-03" };
  for (const d of ["2025-06-01", "2025-06-02", "2025-06-03"]) assert.ok(occ(e, d), d);
  assert.ok(!occ(e, "2025-06-04"));
  assert.ok(!occ(e, "2025-05-31"));
});

test("occ: opakující se událost na víc dní", () => {
  const e = { date: "2025-01-06", end: "2025-01-07", rep: "w" };
  assert.ok(occ(e, "2025-01-14")); // druhý den druhého výskytu
  assert.ok(!occ(e, "2025-01-15"));
});

test("hols: velikonoce a pevné svátky", () => {
  const h26 = hols(2026);
  assert.ok(h26["2026-04-03"]); // Velký pátek
  assert.ok(h26["2026-04-06"]); // Velikonoční pondělí
  assert.equal(Object.keys(h26).length, 13);
  const h25 = hols(2025);
  assert.ok(h25["2025-04-18"] && h25["2025-04-21"]);
  assert.ok(h25["2025-12-24"] && h25["2025-12-26"]);
  assert.ok(!h25["2025-04-20"]); // neděle není zvlášť svátek
});

test("prague: zimní a letní čas", () => {
  assert.equal(prague(new Date("2025-01-15T12:00:00Z")).t, "13:00");
  assert.equal(prague(new Date("2025-07-15T12:00:00Z")).t, "14:00");
  assert.equal(prague(new Date("2025-01-15T23:30:00Z")).d, "2025-01-16");
});

test("weatherCode: základní kódy", () => {
  assert.deepEqual(weatherCode(0), ["☀️", "Jasno"]);
  assert.equal(weatherCode(95)[1], "Bouřka");
});

const wrap = body => "BEGIN:VCALENDAR\n" + body + "\nEND:VCALENDAR";
const ev = lines => "BEGIN:VEVENT\n" + lines.join("\n") + "\nEND:VEVENT";

test("ics: čas v UTC se převede na pražský, přes půlnoc se mění i datum", () => {
  const { items } = parseIcs(wrap(ev(["UID:a1", "DTSTART:20250310T230000Z", "DTEND:20250311T003000Z", "SUMMARY:Pozdě"])));
  assert.equal(items[0].date, "2025-03-11");
  assert.equal(items[0].time, "00:00");
});

test("ics: celodenní víc dní (exkluzivní DTEND)", () => {
  const { items } = parseIcs(wrap(ev(["UID:a2", "DTSTART;VALUE=DATE:20250601", "DTEND;VALUE=DATE:20250604", "SUMMARY:Dovolená"])));
  assert.equal(items[0].date, "2025-06-01");
  assert.equal(items[0].end, "2025-06-03");
});

test("ics: jednodenní celodenní událost nemá end", () => {
  const { items } = parseIcs(wrap(ev(["UID:a3", "DTSTART;VALUE=DATE:20250601", "DTEND;VALUE=DATE:20250602", "SUMMARY:Den"])));
  assert.equal(items[0].end, "");
});

test("ics: COUNT se přepočítá na until", () => {
  const w = parseIcs(wrap(ev(["UID:a", "DTSTART:20250105T090000", "RRULE:FREQ=WEEKLY;COUNT=4", "SUMMARY:Cvičení"]))).items[0];
  assert.equal(w.rep, "w");
  assert.equal(w.until, "2025-01-26");
  const m = parseIcs(wrap(ev(["UID:b", "DTSTART:20250701T080000", "RRULE:FREQ=MONTHLY;COUNT=3", "SUMMARY:Měsíc"]))).items[0];
  assert.equal(m.until, "2025-09-01");
});

test("ics: přeskakuje soukromé, zrušené, složité opakování a výjimky", () => {
  const txt = wrap([
    ev(["UID:1", "CLASS:PRIVATE", "DTSTART;VALUE=DATE:20250101", "SUMMARY:S"]),
    ev(["UID:2", "STATUS:CANCELLED", "DTSTART;VALUE=DATE:20250101", "SUMMARY:Z"]),
    ev(["UID:3", "DTSTART;VALUE=DATE:20250101", "RRULE:FREQ=MONTHLY;INTERVAL=2", "SUMMARY:C"]),
    ev(["UID:4", "RECURRENCE-ID:20250101", "DTSTART;VALUE=DATE:20250101", "SUMMARY:V"]),
    ev(["UID:5", "DTSTART;VALUE=DATE:20250101", "SUMMARY:OK"]),
  ].join("\n"));
  const r = parseIcs(txt, { skipPrivate: true });
  assert.equal(r.items.length, 1);
  assert.deepEqual(r.skipped, {
    "soukromé": 1, "zrušené": 1, "složité opakování": 1, "upravená výjimka z opakování": 1,
  });
  assert.equal(parseIcs(txt, { skipPrivate: false }).items.length, 2);
});

test("ics: escapované znaky a zalomené řádky", () => {
  const { items } = parseIcs(wrap(ev(["UID:x", "DTSTART;VALUE=DATE:20250101", "SUMMARY:Ahoj\\, svět\\nřádek", " dál"])));
  assert.equal(items[0].title, "Ahoj, svět řádekdál");
});

test("plural: české skloňování", () => {
  const f = n => plural(n, "položka", "položky", "položek");
  assert.deepEqual([0, 1, 2, 4, 5, 11, 21].map(f), ["položek", "položka", "položky", "položky", "položek", "položek", "položek"]);
});

test("esc: neprojde žádné HTML", () => {
  assert.equal(esc('<b onclick="x">&\'</b>'), "&lt;b onclick=&quot;x&quot;&gt;&amp;&#39;&lt;/b&gt;");
});

test("heroHtml: texty z uživatelských dat se ošetří, prázdné části se vynechají", () => {
  const h = heroHtml({ lab: "Dnes", tot: "<img src=x>", chips: [{ l: "A", v: 3 }, { l: "B", v: "1", s: "x", warn: true }] });
  assert.ok(!h.includes("<img"));
  assert.ok(h.includes("&lt;img src=x&gt;"));
  assert.ok(!h.includes('class="sub"'));
  assert.equal((h.match(/class="chp/g) || []).length, 2);
  assert.ok(h.includes("chp warn"));
  assert.ok(!heroHtml({ lab: "x", tot: "y" }).includes("chips"));
  assert.ok(heroHtml({ tot: "y", small: true }).includes("tot sm"));
});
