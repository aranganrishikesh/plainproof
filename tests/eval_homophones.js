// Planted errors from the newer sound-alike sets (held-out half B), plus false flags on published writing.
const FR = require("./load")(); const fs = require("fs"), path = require("path");
const SETS = ["brake break","waist waste","wood would","patience patients","presence presents","scene seen","son sun","meat meet","steal steel","tail tale","plain plane","role roll","peak peek","pour pore","sole soul","wait weight","fair fare","flour flower","mail male","pair pear","sale sail","board bored","die dye","heal heel","minor miner","won one","some sum","bear bare","weak week","whole hole","right write","new knew","hear here","peace piece","passed past","principal principle","complement compliment","conscience conscious","farther further","formally formerly","precede proceed","quite quiet","since sense","access excess","affect effect","accept except","loose lose"].map(s => s.split(" "));
const alt = {}; SETS.forEach(s => s.forEach(w => alt[w] = s.filter(x => x !== w)[0]));
const held = fs.readFileSync(__dirname + "/heldout.txt", "utf8").split("\n").filter(Boolean).map(s => s + ".").filter((_, i) => i % 2 === 1);
let tried = 0, caught = 0, fixed = 0;
for (const s of held) { const w = s.split(" "), i = w.findIndex(x => alt[x]); if (i < 0) continue; const o = w[i]; w[i] = alt[o];
  const t = w.join(" "), st = w.slice(0, i).join(" ").length + (i ? 1 : 0); tried++; const h = FR.model.confusions(t).find(c => c.start === st); if (h) { caught++; if (h.alt === o) fixed++; } }
const CORPUS = path.join(__dirname, "..", "corpus", "data");
if (!fs.existsSync(CORPUS)) { console.log("eval_homophones: corpus/data not found (training text is kept on your PC only) - skipped"); process.exit(0); }
const pub = []; (function walk(d) { if (pub.length >= 160) return; for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (pub.length >= 160) return; const p = path.join(d, e.name); if (e.isDirectory()) { if (!/spoken/i.test(e.name)) walk(p); } else if (/\.txt$/.test(e.name)) pub.push(fs.readFileSync(p, "utf8").replace(/\r/g, "").slice(0, 6000)); } })(CORPUS);
let pf = 0; for (const t of pub) pf += FR.model.confusions(t).length;
console.log(`SOUND-ALIKES (${tried} planted): caught ${(100 * caught / tried).toFixed(1)}% | right fix ${(100 * fixed / Math.max(1, caught)).toFixed(1)}% || word-choice flags on ~96k published words: ${pf}`);
