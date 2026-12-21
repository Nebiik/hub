// Sdílený kód bez závislostí (žádný Firebase, žádné DOM).
// Importuje ho prohlížeč (common.js, stránky) i Node (notify.mjs, sync.mjs, testy),
// takže každá funkce existuje jen jednou.

/* ---------- datum ---------- */

// "YYYY-MM-DD" -> číslo dne (dny od 1. 1. 1970, v UTC, takže bez problémů s letním časem)
export const dn = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;

// posun data o k dní
export const ad = (s, k) => new Date((dn(s) + k) * 864e5).toISOString().slice(0, 10);

// Date -> "YYYY-MM-DD" v místním čase
export const ymd = d =>
  d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");

const pragueFmt = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Prague", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

// Date -> {d:"YYYY-MM-DD", t:"HH:MM", h, m} podle pražského času
export function prague(dt) {
  const p = Object.fromEntries(pragueFmt.formatToParts(dt).map(x => [x.type, x.value]));
  return { d: p.year + "-" + p.month + "-" + p.day, t: p.hour + ":" + p.minute, h: +p.hour, m: +p.minute };
}

/* ---------- hash (stejný v prohlížeči i v Node, nesmí se měnit!) ---------- */

export function hash(x) {
  let h = 5381;
  for (const c of x) h = (h * 33 ^ c.charCodeAt(0)) >>> 0;
  return h.toString(36) + x.length.toString(36);
}
// id události importované z kalendáře
export const eventId = uid => "i" + hash(uid);
// id dokumentu s push tokenem
export const tokHash = t => "t" + hash(t);

/* ---------- výskyt události v daný den ---------- */

function occursOn(e, s) {
  if (s < e.date || (e.until && s > e.until)) return false;
  const r = e.rep || (e.type === "bday" || e.type === "nday" ? "y" : "");
  if (!r) return s === e.date;
  if (r === "d") return true;
  if (r === "w") return (dn(s) - dn(e.date)) % 7 === 0;
  if (r === "m") return s.slice(8) === e.date.slice(8);
  return s.slice(5) === e.date.slice(5); // "y"
}

// Událost e (s opakováním a případně na víc dní) probíhá v den s?
export function occ(e, s) {
  const len = e.end && e.end > e.date ? Math.min(366, dn(e.end) - dn(e.date)) : 0;
  for (let k = 0; k <= len; k++) if (occursOn(e, ad(s, -k))) return true;
  return false;
}

/* ---------- státní svátky ---------- */

function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, mo - 1, da);
}

const holCache = {};
// Český státní svátek: {"YYYY-MM-DD": "název"} pro rok y
export function hols(y) {
  if (holCache[y]) return holCache[y];
  const h = {}, E = easter(y);
  const add = (m, d, n) => h[y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0")] = n;
  const gf = new Date(y, E.getMonth(), E.getDate() - 2); // Velký pátek
  const em = new Date(y, E.getMonth(), E.getDate() + 1); // Velikonoční pondělí
  add(1, 1, "Nový rok, Den obnovy samostatného českého státu");
  add(gf.getMonth() + 1, gf.getDate(), "Velký pátek");
  add(em.getMonth() + 1, em.getDate(), "Velikonoční pondělí");
  add(5, 1, "Svátek práce");
  add(5, 8, "Den vítězství");
  add(7, 5, "Den slovanských věrozvěstů Cyrila a Metoděje");
  add(7, 6, "Den upálení mistra Jana Husa");
  add(9, 28, "Den české státnosti");
  add(10, 28, "Den vzniku samostatného československého státu");
  add(11, 17, "Den boje za svobodu a demokracii");
  add(12, 24, "Štědrý den");
  add(12, 25, "1. svátek vánoční");
  add(12, 26, "2. svátek vánoční");
  return holCache[y] = h;
}

/* ---------- počasí (kód Open-Meteo -> ikona a text) ---------- */

export function weatherCode(c) {
  return c === 0 ? ["☀️", "Jasno"]
    : c === 1 ? ["🌤️", "Převážně jasno"]
    : c === 2 ? ["⛅", "Polojasno"]
    : c === 3 ? ["☁️", "Zataženo"]
    : c <= 48 ? ["🌫️", "Mlha"]
    : c <= 55 ? ["🌦️", "Mrholení"]
    : c <= 57 ? ["🌧️", "Mrznoucí mrholení"]
    : c <= 65 ? ["🌧️", "Déšť"]
    : c <= 67 ? ["🌧️", "Mrznoucí déšť"]
    : c <= 77 ? ["🌨️", "Sněžení"]
    : c <= 82 ? ["🌦️", "Přeháňky"]
    : c <= 86 ? ["🌨️", "Sněhové přeháňky"]
    : ["⛈️", "Bouřka"];
}

/* ---------- import z kalendáře (.ics) ---------- */

const ICS_DATE = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/;
const icsText = v => v.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1");

// Převede jeden VEVENT na událost HUBu, nebo vrátí {skip:"důvod"}.
function icsEvent(c, skipPrivate) {
  if (!c.DTSTART || !c.SUMMARY) return { skip: "bez data nebo názvu" };
  if (c["RECURRENCE-ID"]) return { skip: "upravená výjimka z opakování" };
  if (c.STATUS && /CANCELLED/i.test(c.STATUS)) return { skip: "zrušené" };
  if (skipPrivate && c.CLASS && /PRIVATE|CONFIDENTIAL/i.test(c.CLASS)) return { skip: "soukromé" };
  const v = c.DTSTART, m = v.match(ICS_DATE);
  if (!m) return { skip: "nečitelné datum" };

  let d = m[1] + "-" + m[2] + "-" + m[3], t = "";
  if (m[4]) {
    if (m[7]) { // čas v UTC -> pražský čas
      const x = prague(new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])));
      d = x.d; t = x.t;
    } else t = m[4] + ":" + m[5];
  }

  let rep = "", until = "";
  if (c.RRULE) {
    const r = {};
    c.RRULE.split(";").forEach(x => { const [a, b] = x.split("="); r[a] = b; });
    const F = { DAILY: "d", WEEKLY: "w", MONTHLY: "m", YEARLY: "y" }[r.FREQ];
    if (!F || (r.INTERVAL && r.INTERVAL !== "1") || r.BYSETPOS
      || (F === "m" && r.BYDAY) || (F === "w" && r.BYDAY && r.BYDAY.includes(","))) {
      return { skip: "složité opakování" };
    }
    rep = F;
    if (r.UNTIL) {
      const u = r.UNTIL.match(/^(\d{4})(\d\d)(\d\d)/);
      if (u) until = u[1] + "-" + u[2] + "-" + u[3];
    } else if (r.COUNT) {
      const n = +r.COUNT - 1, b = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)));
      if (F === "d") b.setUTCDate(b.getUTCDate() + n);
      if (F === "w") b.setUTCDate(b.getUTCDate() + 7 * n);
      if (F === "m") b.setUTCMonth(b.getUTCMonth() + n);
      if (F === "y") b.setUTCFullYear(b.getUTCFullYear() + n);
      until = b.toISOString().slice(0, 10);
    }
  }

  let end = "";
  const w = c.DTEND && c.DTEND.match(ICS_DATE);
  if (w) {
    // celodenní událost má DTEND o den později (exkluzivní konec)
    const e2 = w[4]
      ? (w[7] ? prague(new Date(Date.UTC(+w[1], +w[2] - 1, +w[3], +w[4], +w[5]))).d : w[1] + "-" + w[2] + "-" + w[3])
      : new Date(Date.UTC(+w[1], +w[2] - 1, +w[3] - 1)).toISOString().slice(0, 10);
    if (e2 > d) end = e2;
  }
  return { item: { uid: c.UID || v + c.SUMMARY, date: d, time: t, title: icsText(c.SUMMARY).slice(0, 80), rep, until, end } };
}

// Přečte text .ics. Vrací {items:[...], skipped:{důvod: počet}}.
export function parseIcs(txt, { skipPrivate = true } = {}) {
  const items = [], skipped = {};
  let c = null;
  txt.replace(/\r?\n[ \t]/g, "").split(/\r?\n/).forEach(l => {
    if (l === "BEGIN:VEVENT") { c = {}; return; }
    if (l === "END:VEVENT") {
      if (c) {
        const r = icsEvent(c, skipPrivate);
        if (r.item) items.push(r.item); else skipped[r.skip] = (skipped[r.skip] || 0) + 1;
      }
      c = null; return;
    }
    if (!c) return;
    const i = l.indexOf(":");
    if (i < 0) return;
    const k = l.slice(0, i).split(";")[0].toUpperCase();
    if (!(k in c)) c[k] = l.slice(i + 1);
  });
  return { items, skipped };
}

/* ---------- text a hlavní karta stránky ---------- */

// České skloňování podle počtu: 1 položka, 2 až 4 položky, jinak položek
export const plural = (n, one, few, many) => (n === 1 ? one : n >= 2 && n <= 4 ? few : many);

// Ošetření textu pro vložení do HTML (názvy seriálů, úkolů a podobně píše uživatel)
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// HTML hlavní karty nahoře na stránce. Styl je ve style.css (.hero).
//   lab: malý popisek, tot: velký text (small: menší písmo pro delší text), sub: řádek pod ním,
//   chips: [{l: popisek, v: hodnota, s: drobný doplněk, warn: zvýrazni}]
export function heroHtml({ lab = "", tot = "", sub = "", chips = [], small = false } = {}) {
  const chip = c => `<div class="chp${c.warn ? " warn" : ""}"><small>${esc(c.l)}</small><b>${esc(c.v)}</b>${c.s ? `<span>${esc(c.s)}</span>` : ""}</div>`;
  return `<div class="lab">${esc(lab)}</div><div class="tot${small ? " sm" : ""}">${esc(tot)}</div>`
    + (sub ? `<div class="sub">${esc(sub)}</div>` : "")
    + (chips.length ? `<div class="chips">${chips.map(chip).join("")}</div>` : "");
}
