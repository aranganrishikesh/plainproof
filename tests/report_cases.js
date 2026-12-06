// The 7 cases from the external evaluation report (inputs reconstructed from its findings).
module.exports = [
  { name: "1 basic grammar", dialect: "en-US", text: "there are too many issues that needs to be resolved.",
    want: ["There are too many issues that need to be resolved."] },
  { name: "2 punctuation", dialect: "en-US", text: "Although the meeting was scheduled for 10 AM we couldn't start on time because the project manager was late however everyone was informed about the delay and the meeting eventually started at 10:45 AM which was quite frustrating for some team members.",
    want: ["10 AM, we couldn't", "was late. However, everyone", "the delay, and the meeting", "10:45 AM, which was"] },
  { name: "3 professional tone", dialect: "en-GB", goals: { formality: "formal" }, text: "I checked the drawings you sent and there's loads of issues that need fixing. Get them sorted asap so we don't run into problems during construction. Let me know when it's done.",
    want: ["there are", "as soon as possible"], rewrite: true },
  { name: "4 technical grammar", dialect: "en-GB", text: "The protection system are designed to isolate the fault within 100 ms. The fault current contribution of the two generators are limited by the transformer impedance. The measured impedance were higher than the value used in the short-circuit study for the BESS switchgear.",
    want: ["protection system is", "generators is", "impedance was"] },
  { name: "5 clarity", dialect: "en-US", text: "The performance is good and the overall system works good.",
    want: ["is good, and the", "works well"] },
  { name: "6 British English", dialect: "en-GB", text: "The test centre's van had a flat tire, so the training program was moved to Monday. The new computer program runs on every laptop.",
    want: ["centre's", "flat tyre", "training programme", "computer program runs"] },
  { name: "7 complex grammar", dialect: "en-US", text: "If I would have known about the changes, I would informed the managers earlier. The managers was not aware about the new schedule, despite they were told twice.",
    want: ["If I had known", "would have informed", "managers were", "aware of", "although they were"] },
];
