const fs = require("fs"), path = require("path"), vm = require("vm");
module.exports = function load() {
  const sandbox = { console, Date, Set, Map, JSON, Math, atob: (s) => Buffer.from(s, "base64").toString("binary") };
  sandbox.window = sandbox; vm.createContext(sandbox);
  const root = path.join(__dirname, "..", "app", "js");
  ["data/words.js", "data/lexicon.js", (process.env.FR_MODEL_FILE || "data/model.js"), "data/calib.js", "data/charmodel.js", "engine/gibberish.js", "engine/model.js", "engine/spell.js", "engine/rules.js", "engine/checker.js", "engine/stats.js", "engine/tone.js", "engine/rewrite.js"]
    .forEach(f => vm.runInContext(fs.readFileSync(path.isAbsolute(f) ? f : path.join(root, f), "utf8"), sandbox, { filename: f }));
  return sandbox.FR;
};
