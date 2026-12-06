// Generalisation check for the v6 rules: fresh error sentences (must be fixed) and correct look-alikes (must stay clean).
const FR = require("./load")();
const ERR = [
  ["The list of approved suppliers are attached.", "list of approved suppliers is"],
  ["The quality of the welds were poor.", "welds was"],
  ["The main purpose of these tests are to find weak points.", "tests is"],
  ["The voltage rating of the cables were checked twice.", "cables was"],
  ["The new cooling pump are running again.", "pump is"],
  ["The final inspection report were sent on Friday.", "report was"],
  ["The design team leader have approved it.", "leader has"],
  ["Our quarterly budget review were postponed.", "review was"],
  ["We found several problems that needs attention.", "problems that need"],
  ["These are the files which contains the results.", "files which contain"],
  ["Engineers who works night shifts get extra pay.", "who work"],
  ["The cables that was installed last week failed.", "cables that were"],
  ["If we would have tested it, we would have found the fault.", "If we had tested"],
  ["If she would have asked, I would have helped.", "If she had asked"],
  ["They should finished the report yesterday.", "should have finished"],
  ["You could called me earlier.", "could have called"],
  ["He might forgot the password.", "might have forgotten"],
  ["She will submitted the form tomorrow.", "will submit"],
  ["Are you aware about the new policy?", "aware of"],
  ["He is responsible of the whole site.", "responsible for"],
  ["The kit comprises of three parts.", "comprises three"],
  ["We went ahead despite we had no approval.", "although we had"],
  ["Despite of the rain, the match continued.", "Despite the rain"],
  ["The engine runs good now.", "runs well"],
  ["Our team performed really good this quarter.", "really well"],
  ["The test went bad because of the weather.", "went badly"],
  ["The project was delayed however the client was patient.", "delayed. However, the client"],
  ["The data looked fine therefore we approved it.", "fine. Therefore, we"],
  ["When the alarm sounded we left the building.", "sounded, we left"],
  ["Because the supplier was late we changed the schedule.", "late, we changed"],
  ["If the test fails tomorrow we will repeat it.", "tomorrow, we will"],
  ["The pump failed and the engineers replaced it within an hour.", "failed, and the engineers"],
  ["I called the office but nobody answered the phone.", "office, but nobody"],
  ["The bus arrived at 9 PM which meant we missed dinner.", "9 PM, which meant"],
];
const OK_US = [
  "The list of approved suppliers is attached.", "The results of the tests are clear.", "The people in the office are friendly.",
  "The majority of the votes were counted.", "A number of issues were raised.", "The rest of the files are on the server.",
  "Half of the students were late.", "The police are investigating.", "The new staff are settling in.", "The data are stored securely.",
  "One of the issues that needs attention is the budget.", "These are the only files that matter.", "If I had known, I would have come.",
  "I don't know if she would have agreed.", "I wonder if they would have noticed.", "You could have called me.", "They will finish tomorrow.",
  "He should need less time next week.", "We would proceed only with approval.", "Despite the rain, we went out.", "Despite being tired, she finished.",
  "The food tastes good.", "You look good today.", "It feels good to be back.", "The plan sounds good to me.", "They are doing good work.",
  "However hard we tried, it failed.", "We can do it however you like.", "It was, however, too late.", "The team, however, disagreed.",
  "When you are ready, call me.", "If it rains we stay inside.", "Because of the delay, we waited.", "Although tired, he kept going.",
  "I like apples and oranges.", "She bought the house and the garden.", "Bread and butter is my favorite snack.", "The difference between the old model and the new one is small.",
  "He opened the door and walked in.", "We checked the logs and found nothing.", "The car which was parked outside belongs to Sam.",
  "Is this the program you installed?", "The computer program crashed again.", "Measure it in meters.", "I tire easily in the heat.",
  "The fish were swimming in circles.", "The sheep are in the field.", "The young are often impatient.", "The cost of repairs has risen.",
  "Each of the reports was checked.", "Neither of the options is ideal.", "The news is good.", "Mathematics is hard.",
  "The analysis that follows is detailed.", "The series of events was strange.", "The man and woman are married.",
  "The things the manager wants are listed below.", "The report my colleagues wrote is excellent.", "What the experts say matters.",
];
const OK_GB = ["The computer program runs every night.", "Please install the program on each laptop.", "We need to program the timer.", "I never tire of this view.",
  "The theatre's new programme starts in May.", "The car's tyre was flat.", "The centre's staff were helpful."];
let ok = 0, fails = [];
for (const [t, want] of ERR) {
  let x = t;
  for (let p = 0; p < 3; p++) { const s = FR.checker.check(x, { settings: { dialect: "en-US" } }).suggestions.filter(s => s.repl.length && s.cat === "correctness").sort((a, b) => b.start - a.start); if (!s.length) break; let last = 1e9; for (const g of s) { if (g.end > last) continue; x = x.slice(0, g.start) + g.repl[0] + x.slice(g.end); last = g.start; } }
  x.includes(want) ? ok++ : fails.push("MISSED  " + t + "  ->  " + x);
}
let fa = 0;
for (const [list, d] of [[OK_US, "en-US"], [OK_GB, "en-GB"]]) for (const t of list) {
  const s = FR.checker.check(t, { settings: { dialect: d } }).suggestions.filter(s => s.cat === "correctness");
  if (s.length) { fa++; fails.push("FALSE   [" + d + "] " + t + "  ->  " + s.map(x => x.rule + ":" + JSON.stringify(x.text) + "->" + x.repl[0]).join(", ")); }
}
console.log(`GRAMMAR v6: fixed ${ok}/${ERR.length} (${(100 * ok / ERR.length).toFixed(0)}%) | false alarms ${fa}/${OK_US.length + OK_GB.length}`);
fails.forEach(f => console.log("  " + f));
