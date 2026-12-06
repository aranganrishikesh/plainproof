// Gibberish detection: keyboard mashing vs real-but-unusual words, and word salad vs real sentences (held-out).
const FR = require("./load")(); const fs = require("fs");
const held = fs.readFileSync(__dirname + "/heldout.txt", "utf8").split("\n").filter(Boolean);
let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const rows = ["qwertyuiop", "asdfghjkl", "zxcvbnm"], letters = "abcdefghijklmnopqrstuvwxyz";
function mash() { const L = 5 + Math.floor(rnd() * 6); let s = ""; const r = rows[Math.floor(rnd() * 3)];
  for (let i = 0; i < L; i++) s += rnd() < 0.7 ? r[Math.floor(rnd() * r.length)] : letters[Math.floor(rnd() * 26)]; return s; }
// real words the dictionary doesn't know (names, places, rare words) from held-out text
const real = []; for (const s of held) for (const w of s.split(" ")) if (/^[a-z]{4,}$/.test(w) && !FR.spell.known(w) && FR.model.freq(w) > 20 && real.length < 1500) real.push(w);
const mashes = Array.from({ length: 1500 }, mash).filter(w => !FR.spell.known(w));
const T = (process.env.TW || "4.6,5.0,5.2,5.6").split(",").map(Number);
for (const t of T) { FR.gibberish.set(t);
  const fa = real.filter(w => FR.gibberish.isGibberishWord(w)).length, hit = mashes.filter(w => FR.gibberish.isGibberishWord(w)).length;
  console.log(`word threshold ${t}: keyboard mashing caught ${(100 * hit / mashes.length).toFixed(1)}% | real unusual words wrongly flagged ${(100 * fa / real.length).toFixed(2)}% (${real.length} words)`); }
const sents = held.filter(s => s.split(" ").length >= 8).slice(0, 1500);
const shuf = s => { const w = s.split(" "); for (let i = w.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [w[i], w[j]] = [w[j], w[i]]; } return w.join(" "); };
const sc = s => FR.model.sentenceScore(s), realS = sents.map(sc).filter(Boolean), salad = sents.map(s => sc(shuf(s))).filter(Boolean);
for (const t of (process.env.TS || "-3.6,-3.8,-4.0,-4.2").split(",").map(Number)) {
  const fa = realS.filter(x => x.unknown < 0.25 && x.avg < t).length, hit = salad.filter(x => x.unknown < 0.25 && x.avg < t).length;
  console.log(`sentence threshold ${t}: word salad caught ${(100 * hit / salad.length).toFixed(1)}% | real sentences wrongly flagged ${(100 * fa / realS.length).toFixed(2)}%`); }
