const FR = require("./load")();
const t = process.argv[2];
const g = process.argv[3] ? JSON.parse(process.argv[3]) : {};
const r = FR.checker.check(t, { goals: g });
for (const s of r.suggestions) console.log(`${s.cat.padEnd(11)} ${s.rule.padEnd(16)} [${s.text}] -> ${JSON.stringify(s.repl)}`);
console.log("ms", r.ms);
