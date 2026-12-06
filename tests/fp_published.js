// False-alarm audit: run the checker on published, edited text and count flags per rule.
const FR = require("./load")(); const fs = require("fs"), path = require("path");
const dir = process.argv[2] || require("path").join(__dirname, "..", "corpus", "data");
const NEW = /^(agreement|conditional|verb-form|preposition|adverb-form|run-on|intro-comma|compound-comma|which-comma|dialect)$/;
const files = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); e.isDirectory() ? walk(p) : /\.txt$/.test(p) && files.push(p); } })(dir);
let words = 0; const count = {}, ex = {};
for (const f of files) {
  const paras = fs.readFileSync(f, "utf8").replace(/\r/g, "").split(/\n\s*\n/).map(p => p.replace(/\s*\n\s*/g, " ").trim()).filter(p => p.split(" ").length >= 12 && !/\t|\|/.test(p));
  for (const p of paras) {
    words += p.split(/\s+/).length;
    for (const s of FR.checker.check(p).suggestions) {
      if (s.cat !== "correctness" || !NEW.test(s.rule)) continue;
      const key = s.rule + (s.title.includes("“") ? "" : "");
      count[key] = (count[key] || 0) + 1; (ex[key] = ex[key] || []).push(p.slice(Math.max(0, s.start - 45), s.end + 30).replace(/\s+/g, " ") + "  =>  " + JSON.stringify(s.repl[0]));
    }
  }
}
console.log(`PUBLISHED TEXT: ${files.length} files, ${words} words`);
for (const k of Object.keys(count).sort((a, b) => count[b] - count[a])) { console.log(`  ${k}: ${count[k]} flags (${(count[k] / words * 10000).toFixed(1)} per 10k words)`); if (process.env.V) ex[k].slice(0, +process.env.V).forEach(e => console.log("      " + e)); }
