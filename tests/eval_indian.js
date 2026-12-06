// Indian English: IE slips get fixed in every dialect; valid IE usage is left alone in en-IN;
// international-reader suggestions appear only outside en-IN.
const FR = require("./load")();
const fixes = [
  ["We will discuss about the plan tomorrow.", "discuss the plan"],
  ["She could not cope up with the pressure.", "cope with"],
  ["I am knowing him since five years.", "i know"],
  ["Can you explain me this rule?", "explain to me"],
  ["One of my friend is a doctor.", "my friends"],
  ["He is senior than me in the office.", "senior to"],
  ["I am having a doubt about the exam.", "i have"],
  ["She did not went to school yesterday.", "not go"],
  ["He can able to finish it today.", "can finish"],
];
const okIN = ["We ate biryani and paneer at the dhaba.", "The aadhaar card arrived by post.", "He bought a new kurta for the wedding.", "The project costs 5 lakh rupees.", "She is my batchmate from college."];
const intl = [["Please prepone the meeting to Monday.", "prepone"], ["Kindly revert by evening.", "revert"], ["The house costs 5 lakh rupees.", "lakh"]];
let pass = 0, total = 0; const fail = [];
const list = (t, d) => FR.checker.check(t, { settings: { dialect: d } }).suggestions;
for (const d of ["en-US", "en-GB", "en-IN"]) for (const [t, want] of fixes) {
  total++; const L = list(t, d); const fixed = L.some(x => x.repl.length && (t.slice(0, x.start) + x.repl[0] + t.slice(x.end)).toLowerCase().includes(want));
  fixed ? pass++ : fail.push(`[${d}] not fixed: ${t}`); }
for (const t of okIN) { total++; const L = list(t, "en-IN").filter(x => x.cat === "correctness"); L.length ? fail.push(`[en-IN] false alarm: ${t} -> ${L.map(x => x.rule).join(",")}`) : pass++; }
for (const [t, w] of intl) {
  total++; const us = list(t, "en-US").some(x => t.slice(x.start, x.end).toLowerCase().includes(w));
  const inn = list(t, "en-IN").some(x => x.rule === "indian-usage");
  us && !inn ? pass++ : fail.push(`international note wrong for: ${t} (US ${us}, IN ${inn})`); }
console.log(`INDIAN ENGLISH: ${pass}/${total} passed`); fail.forEach(f => console.log("  " + f));
