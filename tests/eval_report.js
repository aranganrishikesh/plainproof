// Applies every suggestion Plainproof makes (first option), re-checks, and compares with the expected fixes.
const FR = require("./load")(); const cases = require("./report_cases");
function fixAll(text, opts) {
  for (let pass = 0; pass < 3; pass++) {
    const s = FR.checker.check(text, opts).suggestions.filter(x => x.repl.length && x.cat !== "engagement");
    if (!s.length) break;
    s.sort((a, b) => b.start - a.start); let last = Infinity;
    for (const x of s) { if (x.end > last) continue; text = text.slice(0, x.start) + x.repl[0] + text.slice(x.end); last = x.start; }
  }
  return text;
}
let ok = 0, total = 0;
for (const c of cases) {
  const opts = { settings: { dialect: c.dialect }, goals: c.goals || {} };
  const out = fixAll(c.text, opts), miss = c.want.filter(w => !out.includes(w)); total += c.want.length; ok += c.want.length - miss.length;
  console.log(`${miss.length ? "PART" : "PASS"} ${c.name}: ${c.want.length - miss.length}/${c.want.length}` + (miss.length ? "\n   missing: " + miss.join(" | ") + "\n   output:  " + out : ""));
  if (process.env.V) console.log("   cards: " + FR.checker.check(c.text, opts).suggestions.map(x => `${x.rule}:${x.text}->${x.repl[0]}`).join("  "));
}
console.log(`REPORT CASES: ${ok}/${total} expected fixes present`);
