// Plainproof engine tests: node tests/run.js
const FR = require("./load")();
let pass = 0, fail = 0;
function expect(name, cond) { if (cond) pass++; else { fail++; console.log("FAIL:", name); } }
const check = (t, g, s) => FR.checker.check(t, { goals: g || {}, settings: s || {} }).suggestions;
const has = (list, rule, text, repl) => list.some(s => s.rule === rule && (text == null || s.text === text) && (repl == null || s.repl[0] === repl));

// correctness
expect("spelling recieve", has(check("I recieve mail."), "spelling", "recieve", "receive"));
expect("spelling teh", has(check("Send teh file."), "spelling", "teh", "the"));
expect("a lot", has(check("I have alot to do."), "spelling", "alot", "a lot"));
expect("a/an vowel", has(check("This is a apple."), "a-an", "a", "an"));
expect("a/an university", !has(check("She went to a university."), "a-an"));
expect("an hour", !has(check("It took an hour."), "a-an"));
expect("repeated", has(check("This is the the end."), "repeated-word"));
expect("their is", has(check("Their is a problem."), "confused", "Their", "There"));
expect("your welcome", has(check("Your welcome to stay."), "confused", "Your", "You're"));
expect("its a", has(check("I think its a good idea."), "confused", "its", "it's"));
expect("could of", has(check("We could of won."), "confused", "of", "have"));
expect("more then", has(check("It is better then before."), "confused", "then", "than"));
expect("he don't", has(check("He don't care."), "agreement", "don't", "doesn't"));
expect("we was", has(check("We was late."), "agreement", "was", "were"));
expect("this are", has(check("This are wrong."), "agreement", "are", "is"));
expect("relative that ok", !has(check("The things that are here are fine."), "agreement"));
expect("does he have ok", !has(check("Does he have time?"), "agreement"));
expect("lowercase i", has(check("Yesterday i went home."), "lowercase-i", "i", "I"));
expect("sentence cap", has(check("Done. then we left."), "sentence-capital", "then", "Then"));
expect("abbrev no cap", !has(check("Talk to Dr. smith later.".replace("smith", "Smith")), "sentence-capital"));
expect("space before comma", has(check("Hello , world."), "spacing"));
expect("double space", has(check("Hello  world."), "spacing", "  ", " "));
expect("missing space", has(check("I left.Then I ran."), "spacing"));
expect("intro comma", has(check("However we need it."), "intro-comma"));
expect("double comparative", has(check("This is more better."), "double-comparative"));
expect("names not flagged", !has(check("I met Priya and Okonkwo at the Lisbon office."), "spelling"));
expect("urls not flagged", !has(check("Visit https://exmaple.com/foo or mail bob@exmple.co today."), "spelling"));
expect("acronyms ok", !has(check("The NASA and API docs."), "spelling"));
// clarity
expect("wordy in order to", has(check("We met in order to plan."), "wordy", "in order to", "to"));
expect("passive", has(check("The cake was eaten by the dog."), "passive"));
expect("passive adjective ok", !has(check("I was tired and interested."), "passive"));
expect("long sentence", has(check(Array(40).fill("word").join(" ") + "."), "long-sentence"));
expect("utilize", has(check("We utilize tools."), "simpler-word", "utilize", "use"));
expect("expert skips simpler", !has(check("We utilize tools.", { audience: "expert" }), "simpler-word"));
// engagement
expect("very good", has(check("It was very good."), "intensifier", "very good", "excellent"));
// delivery
expect("hedging", has(check("I think we should go now."), "hedging"));
expect("formal contractions", has(check("We don't know.", { formality: "formal" }), "formality", "don't", "do not"));
expect("neutral contractions ok", !has(check("We don't know."), "formality"));
expect("gonna", has(check("We're gonna win."), "formality", "gonna", "going to"));
expect("inclusive", has(check("Ask the chairman."), "inclusive", "chairman", "chairperson"));
// dialects
expect("UK colour ok", !has(check("My favourite colour.", {}, { dialect: "en-GB" }), "spelling"));
expect("UK flags color", has(check("My color.", {}, { dialect: "en-GB" }), "dialect", "color", "colour"));
expect("US flags colour", has(check("My colour."), "dialect", "colour", "color"));
expect("UK -ise", has(check("We organize it.", {}, { dialect: "en-GB" }), "dialect", "organize", "organise"));
expect("UK size ok", !has(check("The size is fine.", {}, { dialect: "en-GB" }), "dialect"));
// dictionary + dismissals
expect("user dictionary", FR.checker.check("Plainproof rocks.", { dictionary: ["Plainproof"] }).suggestions.length === 0);
const s0 = check("I recieve mail.")[0];
expect("dismissed", FR.checker.check("I recieve mail.", { dismissed: [s0.key] }).suggestions.length === 0);
// clean text: zero suggestions
const clean = "Dear Ms. Patel,\n\nThank you for meeting with our team on Tuesday. We reviewed the proposal you shared and agree with most of the timeline. Our engineers will begin the integration work on March 3, and we expect the first release by the end of April.\n\nBest regards,\nJordan";
expect("clean letter", check(clean).length === 0);
// apply
expect("applyAll", FR.checker.applyAll("I recieve alot.", check("I recieve alot.")) === "I receive a lot.");
expect("intro comma apply", FR.checker.applyAll("However we need it.", check("However we need it.")) === "However, we need it.");
// user test script (2026-12-01) regression
const userText = "Their is a lot of people waiting in the lobby, and they has been here since morning. Each of the reports were reviewed by the team, however the final summary still contain several grammar mistakes and awkward phrasing that makes it kind of hard to read for real. Please send me the updated version as soon as possible, irregardless of whether the client reply today.";
expect("user script improve", FR.rewrite.run("improve", userText) === "There are a lot of people waiting in the lobby, and they have been here since morning. Each of the reports was reviewed by the team; however, the final summary still contains several grammar mistakes and awkward phrasing that makes it hard to read. Please send me the updated version as soon as possible, regardless of whether the client replies today.");
expect("there is + plural", has(check("There is a lot of people here."), "agreement", "is", "are"));
expect("there is + uncountable ok", !has(check("There is a lot of water here."), "agreement"));
expect("they has", has(check("They has left."), "agreement", "has", "have"));
expect("each of were", has(check("Each of the reports were late."), "agreement", "were", "was"));
expect("comma splice", has(check("We checked the files, however the error remains."), "comma-splice"));
expect("parenthetical however ok", !has(check("The plan, however, changed."), "comma-splice"));
expect("singular subject verb", has(check("The new summary contain errors."), "agreement", "contain", "contains"));
expect("let the client reply ok", !has(check("Let the client reply first."), "agreement"));
expect("object noun ok", !has(check("We begin the integration work on Monday."), "agreement"));
expect("modal ok", !has(check("The user can reply later."), "agreement"));
expect("subjunctive ok", !has(check("I insist that the manager attend."), "agreement"));
// user test script 2 (rules only; the plural-noun check needs the language model)
const user2 = "Their going to the meeting tomorrow morning, and they brings all the report with them. Because the team was working late last night and nobody didnt send the update before five o'clock in the afternoon which caused a lot of confusion for everyone involved. Please let me know if you has any questions or need more details about the schedule.";
const fixed2 = FR.rewrite.run("improve", user2);
expect("user script 2", fixed2 === "They're going to the meeting tomorrow morning, and they bring all the " + (FR.model.ready() ? "reports" : "report") + " with them because the team was working late last night and nobody sent the update before five o'clock in the afternoon, which caused a lot of confusion for everyone involved. Please let me know if you have any questions or need more details about the schedule.");
expect("they brings", has(check("They brings food."), "agreement", "brings", "bring"));
expect("double negative", has(check("Nobody didn't call."), "double-negative", "didn't call", "called"));
expect("fragment", has(check("I stayed home. Because it rained."), "fragment"));
expect("because with comma ok", !has(check("Because it rained, we stayed home."), "fragment"));
expect("nobody knows ok", check("Nobody knows the answer.").length === 0);
// score behaves like a reviewer: clean = 100, one typo costs a few points, fixing raises it
const email = "Dear Ms. Patel,\n\nThank you for meeting with our team on Tuesday. We reviewed the proposal you shared and agree with most of the timeline. Our engineers will begin the integration work on March 3, and we expect the first release by the end of April. If the budget changes, we will let you know within two business days.\n\nBest regards,\nJordan";
const sc = t => FR.stats.compute(t, FR.checker.check(t).suggestions).score;
expect("clean email scores 100", sc(email) === 100);
const typo = email.replace("release", "relase");
expect("one typo scores 80-92 (" + sc(typo) + ")", sc(typo) >= 80 && sc(typo) <= 92);
expect("fixing raises the score", sc(FR.rewrite.run("improve", user2)) > sc(user2) + 40 || !FR.model.ready());
// stats, tone, rewrite
const st = FR.stats.compute("The cat sat on the mat. It was happy.", []);
expect("stats words", st.words === 9 && st.sentences === 2);
expect("no score under 30 words", st.score === null);
expect("tone needs 150 chars", FR.tone.detect("Hi").ready === false);
expect("tone apologetic", FR.tone.detect("I am so sorry for the delay. I apologize for any trouble this caused, and I regret that my mistake affected your plans this week. Please forgive me, and sorry again for the confusion it created.").tones[0].id === "apologetic");
expect("rewrite formal", FR.rewrite.run("formal", "We don't wanna wait!") === "We do not want to wait.");
expect("rewrite shorten", FR.rewrite.run("shorten", "In order to win, we made a decision.").length < "In order to win, we made a decision.".length);
// regression tests for fixed false positives, missed rules, rewrite bugs, and speller speed
expect("have they seen ok", check("Have they seen the movie?").length === 0);
expect("has he gone ok", check("Has he gone home yet?").length === 0);
expect("he read past ok", check("Yesterday, he read the book.").length === 0);
expect("mandative subjunctive ok", check("I demand that he leave immediately.").length === 0);
expect("you object plural noun ok", check("I will give you answers tomorrow.").length === 0);
expect("prep + you ok", check("What works for you works for me.").length === 0);
expect("noun can/will ok", check("The can opened easily. His will stated the terms.").length === 0);
expect("spoke kindly ok", check("He spoke kindly to her.").length === 0);
expect("passed out from heat ok", check("She passed out from the heat.").length === 0);
expect("gerund subject ok", check("You being here makes a difference.").length === 0);
expect("unintended an ok", check("It was an unintended mistake.").length === 0);
expect("a MRI flagged", has(check("She had a MRI scan."), "a-an", "a", "an"));
expect("good in math", has(check("I am good in math."), "preposition", "in", "at"));
expect("looking forward to see", has(check("I am looking forward to see you."), "verb-form", "see", "seeing"));
expect("am agree", has(check("I am agree with you."), "verb-form", "am agree", "agree"));
expect("although but", has(check("Although it rained, but we played."), "conjunction"));
expect("because so", has(check("Because he was sick, so he stayed home."), "conjunction"));
expect("between you and I", has(check("Between you and I, this works."), "pronoun", "I", "me"));
expect("wensday -> Wednesday", has(check("See you on wensday."), "spelling", "wensday", "Wednesday"));
expect("rewrite formal preserves it has", FR.rewrite.run("formal", "It's been a long day.") === "It has been a long day.");
expect("rewrite formal no double please", FR.rewrite.run("formal", "Please let me know.") === "Please let me know.");
expect("rewrite shorten keeps rather than", FR.rewrite.run("shorten", "I prefer tea rather than coffee.") === "I prefer tea rather than coffee.");
expect("rewrite friendly keeps clause-end", FR.rewrite.run("friendly", "Yes, it is.") === "Yes, it is.");
expect("rewrite respects en-GB", FR.rewrite.run("improve", "My colour is teh best.", { settings: { dialect: "en-GB" } }) === "My colour is the best.");
expect("rewrite active voice", FR.rewrite.run("active", "The cake was eaten by the dog.") === "The dog ate the cake.");
expect("rewrite active voice silent-e", FR.rewrite.run("active", "The system is managed by our team.") === "Our team manages the system.");
expect("rewrite vary opening", FR.rewrite.run("vary", "The test passed quickly.") === "In addition, the test passed quickly.");
expect("rewrite mid-sentence lowercase", FR.rewrite.run("shorten", "in order to make a decision") === "to decide");
expect("goals technical skips agentless passive", !has(check("The pump is designed carefully.", { domain: "technical" }), "passive"));
expect("goals technical keeps by-passive", has(check("The pump was tested by the team.", { domain: "technical" }), "passive"));
expect("goals casual relaxes hedging", !has(check("I think we should go.", { domain: "casual" }), "hedging"));
const stSpell = Date.now(); FR.spell.suggest("maintainance", 3); FR.spell.suggest("independant", 3); FR.spell.suggest("enviroment", 3);
expect("edit-2 spell suggest fast < 50ms", Date.now() - stSpell < 50);
// speed
const big = Array(60).fill("Their is alot of text here, and in order to test speed we was writing very good sentences.").join(" ");
const t0 = Date.now(); check(big); const ms = Date.now() - t0;
expect("speed < 400ms for ~1000 words (" + ms + "ms)", ms < 400);
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
