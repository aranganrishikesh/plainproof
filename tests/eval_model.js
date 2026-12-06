// Model quality on held-out sentences (never trained on). Half A tunes, half B reports.
// usage: node eval_model.js [tune]
const FR = require("./load")();
const fs = require("fs"), path = require("path");
if (!FR.model.ready()) { console.log("No model loaded."); process.exit(1); }
const held = fs.readFileSync(path.join(__dirname, "heldout.txt"), "utf8").split("\n").filter(Boolean).map(s => s + ".");
const SETS = [["their","there","they're"],["your","you're"],["its","it's"],["then","than"],["to","too"],["affect","effect"],["lose","loose"],["weather","whether"],["whose","who's"],["were","where"],["of","off"],["form","from"],["are","our"],["an","and"],["know","no"],["hear","here"],["passed","past"],["quite","quiet"],["peace","piece"],["by","buy"],["new","knew"],["right","write"],["through","threw"],["accept","except"],["advice","advise"],["lead","led"],["week","weak"],["whole","hole"],["later","latter"],["chose","choose"]];
const alt = {}; SETS.forEach(s => s.forEach(w => alt[w] = s.filter(x => x !== w)));
function run(sents, th) {
  let fa = 0, tried = 0, caught = 0, fixed = 0;
  for (const s of sents) {
    if (FR.model.confusions(s, th).length) fa++;
    const words = s.split(" "), idx = words.findIndex(w => alt[w]);
    if (idx < 0) continue;
    const orig = words[idx], bad = alt[orig][0]; words[idx] = bad;
    const t = words.join(" "), start = words.slice(0, idx).join(" ").length + (idx ? 1 : 0);
    tried++; const hit = FR.model.confusions(t, th).find(c => c.start === start);
    if (hit) { caught++; if (hit.alt === orig) fixed++; }
  }
  return { fa: 100 * fa / sents.length, recall: 100 * caught / tried, prec: 100 * fixed / Math.max(1, caught), tried, n: sents.length };
}
const A = held.filter((_, i) => i % 2 === 0), B = held.filter((_, i) => i % 2 === 1);
if (process.argv[2] === "tune") {
  for (const nb of (process.env.NB || "0.2,0.35,0.5").split(",").map(Number)) for (const th of (process.env.TH || "1.3,1.6,2.0").split(",").map(Number)) {
    FR.model.setWeights(nb, 1 - nb, th); const r = run(A, th);
    console.log(`nb ${nb} th ${th}: false alarms ${r.fa.toFixed(2)}% | caught ${r.recall.toFixed(1)}% | right fix ${r.prec.toFixed(1)}%`);
  }
} else {
  const r = run(B, FR.model.THRESH);
  console.log(`HELD-OUT (half B, ${r.n} sentences): false alarms ${r.fa.toFixed(2)}% | caught ${r.recall.toFixed(1)}% of ${r.tried} planted errors | right fix ${r.prec.toFixed(1)}%`);
}
