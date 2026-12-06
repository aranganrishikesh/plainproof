// Spelling-correction accuracy on held-out sentences: plant one realistic typo per sentence,
// check that Plainproof flags it and that its first suggestion is the original word.
const FR = require("./load")(); const fs = require("fs");
if (process.env.RK) FR.model.setRank(...process.env.RK.split(",").map(Number));
const held = fs.readFileSync(__dirname + "/heldout.txt", "utf8").split("\n").filter(Boolean);
const KB = ["qwertyuiop", "asdfghjkl", "zxcvbnm"], near = {};
KB.forEach((r, i) => r.split("").forEach((c, j) => near[c] = [r[j - 1], r[j + 1], (KB[i - 1] || "")[j], (KB[i + 1] || "")[j]].filter(Boolean).join("")));
let seed = +process.env.SEED || 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function typo(w) {
  const i = 1 + Math.floor(rnd() * (w.length - 2)), k = Math.floor(rnd() * 4);
  if (k === 0) return w.slice(0, i) + w.slice(i + 1);                                         // missing letter
  if (k === 1) return w.slice(0, i) + w[i] + w.slice(i);                                       // doubled letter
  if (k === 2) return w.slice(0, i - 1) + w[i] + w[i - 1] + w.slice(i + 1);                    // swapped
  const n = near[w[i]] || "e"; return w.slice(0, i) + n[Math.floor(rnd() * n.length)] + w.slice(i + 1);   // neighbouring key
}
let tried = 0, flagged = 0, top1 = 0, top3 = 0; const N = +process.argv[2] || 1500;
for (const s of held) {
  if (tried >= N) break;
  const words = s.split(" "), idx = words.findIndex((w, i) => i > 0 && /^[a-z]{4,}$/.test(w) && FR.spell.known(w) && FR.COMMON && rnd() < 0.5);
  if (idx < 0) continue;
  const orig = words[idx], bad = typo(orig);
  if (FR.spell.known(bad)) continue;
  words[idx] = bad; let t = words.join(" ") + "."; t = t[0].toUpperCase() + t.slice(1);
  tried++;
  const start = t.toLowerCase().indexOf(" " + bad + " ") + 1 || t.toLowerCase().indexOf(" " + bad + ".") + 1;
  const sg = FR.checker.check(t).suggestions.find(x => (x.rule === "spelling" || x.rule === "gibberish") && x.start === start);
  if (!sg) continue; flagged++;
  if ((sg.repl[0] || "").toLowerCase() === orig) top1++;
  if (sg.repl.slice(0, 3).some(r => r.toLowerCase() === orig)) top3++;
}
console.log(`SPELLING (${tried} planted typos): flagged ${(100 * flagged / tried).toFixed(1)}% | right word first ${(100 * top1 / tried).toFixed(1)}% | in top 3 ${(100 * top3 / tried).toFixed(1)}%`);
