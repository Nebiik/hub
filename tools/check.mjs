// Kontrola syntaxe všech .js/.mjs a inline <script type="module"> v .html.
// Použití: node tools/check.mjs   (bez závislostí)
import { readdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const tmp = mkdtempSync(join(tmpdir(), "hubcheck-"));
let bad = 0, n = 0;

const check = (file, label) => {
  n++;
  try { execFileSync("node", ["--check", file], { stdio: "pipe" }); }
  catch (e) { bad++; console.error("CHYBA v " + label + "\n" + String(e.stderr || e.message).split("\n").slice(0, 6).join("\n")); }
};

for (const f of readdirSync(root)) {
  if (/\.(m?js)$/.test(f)) check(join(root, f), f);
  if (f.endsWith(".html")) {
    const t = readFileSync(join(root, f), "utf8");
    [...t.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].forEach((m, i) => {
      const p = join(tmp, f.replace(/\W/g, "_") + i + ".mjs");
      writeFileSync(p, m[1]);
      check(p, f + " (inline modul " + (i + 1) + ")");
    });
  }
}
rmSync(tmp, { recursive: true, force: true });
console.log("Zkontrolováno " + n + " souborů/modulů, chyb: " + bad);
process.exit(bad ? 1 : 0);
