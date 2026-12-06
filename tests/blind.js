// Blind set: written after the rules were tuned, never used for tuning. Same scoring as benchmark.js.
const FR = require("./load")();
const ERR = [
["The invoice were sent on Tuesday.","The invoice was sent on Tuesday."],
["Our supplier have raised prices.","Our supplier has raised prices."],
["She dont answer her phone.","She doesn't answer her phone."],
["I recieved your message this morning.","I received your message this morning."],
["The comittee will meet later.","The committee will meet later."],
["This will definitly help.","This will definitely help."],
["We should of booked earlier.","We should have booked earlier."],
["You're car is blocking the gate.","Your car is blocking the gate."],
["Its not my fault.","It's not my fault."],
["The company changed it's logo.","The company changed its logo."],
["There going to be late.","They're going to be late."],
["My brother is older then me.","My brother is older than me."],
["I need a advice from you.","I need advice from you."],
["He bought a umbrella yesterday.","He bought an umbrella yesterday."],
["It was a honor to meet you.","It was an honor to meet you."],
["The children was playing outside.","The children were playing outside."],
["Everybody are welcome.","Everybody is welcome."],
["The prices of the tickets is high.","The prices of the tickets are high."],
["She have finished the project.","She has finished the project."],
["We has a problem.","We have a problem."],
["Last week we visit our grandparents.","Last week we visited our grandparents."],
["They have ate already.","They have eaten already."],
["He has wrote three books.","He has written three books."],
["I seen it yesterday.","I saw it yesterday."],
["Please send me the the file.","Please send me the file."],
["i will call you later.","I will call you later."],
["the meeting starts at noon.","The meeting starts at noon."],
["Thanks , see you soon.","Thanks, see you soon."],
["We were tired, however we kept working.","We were tired; however, we kept working."],
["Nobody never told me.","Nobody ever told me."],
["I can't find nothing.","I can't find anything."],
["This is the most best option.","This is the best option."],
["We have five meeting today.","We have five meetings today."],
["Both car are red.","Both cars are red."],
["He doesnt like it.","He doesn't like it."],
["The tool is easy to loose.","The tool is easy to lose."],
["I wonder weather it will rain.","I wonder whether it will rain."],
["Turn of your phone, please.","Turn off your phone, please."],
["She is to tired to work.","She is too tired to work."],
["We was planning a trip.","We were planning a trip."],
["Alot of people agree.","A lot of people agree."],
["The report contain errors.","The report contains errors."],
["He work at the bank.","He works at the bank."],
["They goes home at five.","They go home at five."],
["I would like to recieve updates.","I would like to receive updates."],
];
const CLEAN = [
"We shipped the order on Tuesday.","The supplier has raised prices again.","She doesn't answer emails after six.","The committee meets every month.",
"We should have booked earlier.","Your car is blocking the gate.","It's not my fault.","The company changed its logo.","They're going to be late.",
"My brother is older than me.","I need some advice.","It was an honor to meet you.","The children were playing outside.","Everybody is welcome.",
"The prices of the tickets are high.","Last week we visited our grandparents.","They have eaten already.","He has written three books.",
"I saw it yesterday.","Thanks, see you soon.","We were tired; however, we kept working.","Nobody told me.","This is the best option.",
"We have five meetings today.","Both cars are red.","The tool is easy to lose.","Turn off your phone, please.","She is too tired to work.",
"A lot of people agree.","The report contains errors.","He works at the bank.","They go home at five.","Where are you going?",
"There were too many people there.","Let them decide.","I had to go.","If it rains, we will stay inside.","What she said was true.",
"The team has two new members.","Our goal is simple: ship on time.","He said he would come.","Sales grew by 12% in Q3.",
"Send the file to Maria before noon.","Neither option works for us.","I wish I were taller.","Do you know where they live?",
"Running every day keeps me healthy.","The museum, which opened in 1990, is free.","Can you help me move on Saturday?","That is exactly what I meant.",
];
function span(a, b) { let i = 0; while (i < a.length && a[i] === b[i]) i++; let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++; return [i, a.length - j]; }
let fix = 0; const miss = [];
for (const [bad, good] of ERR) {
  const [s, e] = span(bad, good);
  const hits = FR.checker.check(bad).suggestions.filter(x => x.start <= e + 1 && x.end >= s - 1);
  const ok = hits.some(h => h.repl.length && FR.checker.apply(bad, h, 0) === good) || FR.rewrite.run("improve", bad) === good;
  if (ok) fix++; else miss.push(bad + (hits.length ? "  [flagged: " + hits.map(h => h.repl[0]).join("/") + "]" : "  [not flagged]"));
}
let fa = 0; const fas = [];
for (const c of CLEAN) { const l = FR.checker.check(c).suggestions.filter(x => x.cat === "correctness"); if (l.length) { fa++; fas.push(c + " -> " + l.map(x => x.text + "=>" + x.repl[0]).join(", ")); } }
console.log(`BLIND: fixed ${fix}/${ERR.length} (${Math.round(100 * fix / ERR.length)}%) | clean sentences flagged ${fa}/${CLEAN.length}`);
console.log("missed:\n " + miss.join("\n ")); console.log("false alarms:\n " + fas.join("\n "));
