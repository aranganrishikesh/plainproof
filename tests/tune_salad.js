// Tunes the word-salad check: real held-out sentences vs the same words shuffled.
const FR = require("./load")(); const fs = require("fs");
const held = fs.readFileSync(__dirname + "/heldout.txt", "utf8").split("\n").filter(Boolean);
let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const sents = held.filter(s => s.split(" ").length >= 8).slice(0, +process.argv[2] || 1500);
const shuf = s => { const w = s.split(" "); for (let i = w.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [w[i], w[j]] = [w[j], w[i]]; } return w.join(" "); };
const R = sents.map(s => FR.model.sentenceScore(s)).filter(x => x && x.unknown < 0.25), S = sents.map(s => FR.model.sentenceScore(shuf(s))).filter(x => x && x.unknown < 0.25);
for (const sr of [0.35, 0.45, 0.55]) for (const av of [-3.0, -3.3, -3.6]) {
  const f = x => x.seen < sr && x.avg < av;
  console.log(`seen<${sr} & avg<${av}: salad caught ${(100 * S.filter(f).length / S.length).toFixed(1)}% | real flagged ${(100 * R.filter(f).length / R.length).toFixed(2)}%`); }
