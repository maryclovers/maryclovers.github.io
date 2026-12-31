// the trial plan, written down as data. the plan is H2Q-MC-LZZT, a real Alzheimer's patch trial that is public.
// S numbers are the section of the plan each thing comes from, and SoE is its table of visits (attachment LZZT.1).
// if the plan changes, this is the file that changes.
(function (root) {
  const yn = (id, label) => ({ id, label, type: "yn" });
  const date = (id, label) => ({ id, label, type: "date" });
  const time = (id, label) => ({ id, label, type: "datetime" });
  const num = (id, label, unit = "", decimals = 0) => ({ id, label, type: "num", unit, decimals });
  const pick = (id, label, ...options) => ({ id, label, type: "pick", options });
  const text = (id, label) => ({ id, label, type: "text" });

  const VISITS = [
    { id: "1", week: -2, name: "Visit 1, first check" }, { id: "2", week: -0.3, name: "Visit 2, heart monitor goes on" },
    { id: "3", week: 0, name: "Visit 3, start" }, { id: "4", week: 2, name: "Visit 4, week 2" }, { id: "5", week: 4, name: "Visit 5, week 4" },
    { id: "7", week: 6, name: "Visit 7, week 6" }, { id: "8", week: 8, name: "Visit 8, week 8" }, { id: "9", week: 12, name: "Visit 9, week 12" },
    { id: "10", week: 16, name: "Visit 10, week 16" }, { id: "11", week: 20, name: "Visit 11, week 20" }, { id: "12", week: 24, name: "Visit 12, week 24" },
    { id: "13", week: 26, name: "Visit 13, week 26" }, { id: "ET", week: null, name: "Left early" }, { id: "RT", week: null, name: "Came back after leaving" },
  ];
  const DRUG = ["3", "4", "5", "7", "8", "9", "10", "11", "12", "13", "ET"];
  const AFTER = ["4", "5", "7", "8", "9", "10", "11", "12", "13", "ET"];
  const SCORES = ["3", "8", "10", "12", "ET", "RT"];

  const JOIN = [
    ["i1", "Man, or a woman past the menopause, aged 50 or over"], ["i2", "Probable Alzheimer's by the NINCDS and ADRDA guidelines"],
    ["i3", "Memory test (MMSE) between 10 and 23"], ["i4", "Hachinski score of 4 or less"], ["i5", "Brain scan in the past year that fits Alzheimer's"],
    ["i6", "Consent signed by the patient (or their legal representative) and the carer"], ["i7", "Lives close enough to be followed up"],
    ["i8", "Has a reliable carer, and both can communicate in English"]];
  const KEEP_OUT = [
    ["e9", "Took part in a xanomeline study before"], ["e10", "Trial drug or approved Alzheimer's medicine in the last 30 days"], ["e11", "In hospital with a serious illness in the last 3 months"],
    ["e12", "Serious nerve or brain condition, such as stroke, seizures or Parkinson's"], ["e13", "Depression in the last 3 months"], ["e14", "Schizophrenia, bipolar, or alcohol or drug dependence in 5 years"],
    ["e15", "Fainting (syncope) in 5 years"], ["e16", "ECG shows one of the listed heart rhythm problems"], ["e17", "Serious heart disorder in 5 years, or resting pulse under 50 or over 100"],
    ["e18", "Serious stomach, bowel or liver disorder in 5 years"], ["e19", "Serious hormone disorder in 5 years"], ["e20", "Serious lung disorder in 5 years"],
    ["e21", "Serious kidney or bladder disorder in 5 years"], ["e22", "Serious rheumatic disorder in 5 years"], ["e23", "HIV"], ["e24", "Neurosyphilis, meningitis or encephalitis in 5 years"],
    ["e25", "Cancer in 5 years, apart from the exceptions listed"], ["e26", "Cannot see, hear or communicate well enough to take part"], ["e27", "Blood results past the limits in the plan"],
    ["e28", "Folate, B12 or thyroid results outside the limits"], ["e29", "Positive syphilis test"], ["e30", "HbA1c over 9.5%"], ["e31", "Took a medicine on the washout list too recently"]];
  const HACHINSKI = [["Abrupt onset", 2], ["Gets worse in steps", 1], ["Goes up and down", 2], ["Confused at night", 1], ["Personality mostly kept", 1], ["Depression", 1],
    ["Physical complaints", 1], ["Emotional outbursts", 1], ["History of high blood pressure", 1], ["History of strokes", 2], ["Signs of atherosclerosis", 1],
    ["Focal nerve symptoms", 2], ["Focal nerve signs", 2]];

  const standing = (n) => [num(`sys${n}`, `Standing ${n} min, top number`, "mmHg"), num(`dia${n}`, `Standing ${n} min, bottom number`, "mmHg"), num(`pulse${n}`, `Standing ${n} min, pulse`, "a minute")];
  const FORMS = [
    { id: "visit", name: "Visit date", at: VISITS.map((v) => v.id), from: "SoE", fields: [date("date", "Date of this visit")] },
    { id: "consent", name: "Consent", at: ["1"], from: "S3.4.1", fields: [date("date", "Date signed"), yn("patient", "Signed by the patient or their legal representative"), yn("carer", "Signed by the carer")] },
    { id: "person", name: "About the patient", at: ["1"], from: "S3.4.2.1", fields: [date("born", "Date of birth"), pick("sex", "Sex", "Female", "Male"), yn("menopause", "If female, past the menopause")] },
    { id: "hachinski", name: "Hachinski score", at: ["1"], from: "S3.4.2.1 [4]", fields: HACHINSKI.map(([t], i) => yn(`h${i + 1}`, t)) },
    { id: "mmse", name: "Memory test (MMSE)", at: ["1"], from: "S3.4.2.1 [3]", fields: [num("total", "Total out of 30")] },
    { id: "exam", name: "Physical exam", at: ["1", "13", "ET"], from: "SoE", fields: [num("height", "Height", "cm", 1), num("weight", "Weight", "kg", 1), pick("result", "Result", "Normal", "Something found"), text("found", "What was found")] },
    { id: "history", name: "Past illnesses", at: ["1"], from: "SoE", many: true, fields: [text("what", "Illness"), num("year", "Year it started"), yn("ongoing", "Still going on")] },
    { id: "habits", name: "Habits", at: ["1"], from: "SoE", fields: [num("cigarettes", "Cigarettes a day"), num("alcohol", "Drinks a week"), num("caffeine", "Cups of tea or coffee a day")] },
    { id: "xray", name: "Chest X-ray", at: ["1"], from: "SoE", fields: [date("date", "Date"), pick("result", "Result", "Normal", "Abnormal, does not matter", "Abnormal, matters")] },
    { id: "scan", name: "Brain scan", at: ["1"], from: "S3.4.2.1 [5]", fields: [date("date", "Date of the scan"), pick("type", "Type", "CT", "MRI"), yn("fits", "Fits Alzheimer's")] },
    { id: "apoe", name: "Blood for Apo E", at: ["4"], from: "SoE", fields: [yn("taken", "Sample taken")] },
    { id: "eligible", name: "Can they join?", at: ["1"], from: "S3.4.2", fields: [...JOIN, ...KEEP_OUT].map(([id, label]) => ({ ...yn(id, label), group: id[0] === "i" ? "Must all be yes" : "Must all be no" })) },
    { id: "random", name: "Given a study number", at: ["3"], from: "SoE", fields: [date("date", "Date"), text("number", "Study number")] },
    { id: "vitals", name: "Blood pressure, pulse and temperature", at: VISITS.map((v) => v.id), from: "S3.9.3.4.1", fields: [num("temp", "Temperature", "°C", 1),
      num("sys0", "Lying down, top number", "mmHg"), num("dia0", "Lying down, bottom number", "mmHg"), num("pulse0", "Lying down, pulse", "a minute"), ...standing(1), ...standing(3)] },
    { id: "monitorOn", name: "24-hour heart monitor on", at: ["2"], from: "S3.9.3.4.2", fields: [time("on", "Put on")] },
    { id: "monitorOff", name: "24-hour heart monitor off", at: ["3"], from: "S3.9.3.4.2", fields: [time("off", "Taken off"), num("hours", "Hours it recorded", "hours", 1), num("sleep", "Hours of those asleep", "hours", 1)] },
    { id: "ecg", name: "ECG", at: ["1", "4", "5", "7", "8", "9", "10", "11", "12", "13", "ET"], from: "S3.9.3.4.2", fields: [date("date", "Date"), num("rate", "Heart rate", "a minute"), pick("result", "Result", "Normal", "Abnormal, does not matter", "Abnormal, matters")] },
    { id: "patch", name: "Test patch, no drug in it", at: ["1"], from: "SoE", fields: [yn("worn", "Worn"), yn("ok", "Patient and carer coped with it")] },
    { id: "blood", name: "Blood tests", at: ["1", ...AFTER], from: "S3.9.3.3", fields: [date("date", "Date taken"), num("alt", "ALT", "IU/L"), num("ggt", "GGT", "IU/L"), num("alp", "ALP", "IU/L"),
      num("eos", "Eosinophils", "x10³/µL", 2), num("glucose", "Glucose, not fasting", "mg/dL"), num("hb", "Haemoglobin", "g/dL", 1), num("sodium", "Sodium", "mmol/L"), num("potassium", "Potassium", "mmol/L", 1)] },
    { id: "blood1", name: "Extra blood tests, first visit only", at: ["1"], from: "S3.4.2.2 [28]", fields: [num("folate", "Folate", "ng/mL", 1), num("b12", "Vitamin B12", "pg/mL"), num("tsh", "TSH", "", 2), yn("vitamins", "Takes vitamin supplements"), yn("thyroid", "On a steady dose of thyroid medicine"), pick("syphilis", "Syphilis screen", "Negative", "Positive")] },
    { id: "a1c", name: "HbA1c", at: ["1"], from: "S3.4.2.2 [30]", optional: true, fields: [yn("diabetic", "Known diabetic"), num("value", "HbA1c", "%", 1)] },
    { id: "urine", name: "Urine test", at: ["1", "4", "9", "12", "ET"], from: "S3.9.3.3", fields: [date("date", "Date taken"), pick("protein", "Protein", "Negative", "Trace", "1+", "2+", "3+"), pick("glucose", "Glucose", "Negative", "Trace", "1+", "2+", "3+"), pick("blood", "Blood", "Negative", "Trace", "1+", "2+", "3+")] },
    { id: "plasma", name: "Blood for drug level", at: ["3", "4", "5", "7", "9", "11", "ET"], from: "S3.9.2", fields: [time("taken", "Exact time it was taken"), time("patch", "Last patch put on")] },
    { id: "drug", name: "Patches", at: DRUG, from: "S3.6", fields: [num("out", "Given out today"), num("back", "Brought back, used and unused"), num("lastOut", "Given out last time"), yn("reduced", "Dose cut or missed in the last 24 hours"), num("replaced", "Days a patch fell off and was replaced, last 30 days", "days")] },
    { id: "adas", name: "ADAS-Cog", at: SCORES, from: "S3.9.1.1", fields: [num("eleven", "First 11 parts, out of 70"), num("all", "All 14 parts")] },
    { id: "cibic", name: "CIBIC+", at: SCORES, from: "S3.9.1.1", fields: [num("score", "Score, 1 to 7")] },
    { id: "dad", name: "DAD", at: SCORES, from: "S3.9.1.1", fields: [num("score", "Score, percent", "%")] },
    { id: "npi", name: "NPI-X", at: ["3", "4", "5", "7", "8", "9", "10", "11", "12", "13", "ET", "RT"], from: "S3.9.1.1", fields: [num("score", "Total of the 9 areas, out of 108")] },
    { id: "survey", name: "What the carer thinks of the patches", at: ["13", "ET"], from: "S3.9.1.1", fields: [yn("done", "Survey filled in")] },
    { id: "end", name: "Why they stopped", at: ["13", "ET"], from: "the real trial's own form", fields: [pick("why", "Main reason", "Finished the trial", "Something went wrong", "Died", "It was not working", "Could not reach them", "Their own or their carer's choice", "The doctor or sponsor decided", "Should not have joined"), date("last", "Last day a patch was worn")] },
    { id: "meds", name: "Other medicines", at: ["1", "3", "4", "5", "7", "8", "9", "10", "11", "12", "13", "ET", "RT"], from: "SoE", many: true, fields: [text("name", "Medicine"), date("start", "Started"), date("stop", "Stopped"), yn("ongoing", "Still taking it"), text("why", "What for")] },
    { id: "events", name: "Anything that went wrong", at: VISITS.map((v) => v.id), from: "S3.9.3.2", many: true, fields: [text("what", "What happened"), date("start", "Started"), date("stop", "Stopped"), yn("ongoing", "Still going on"), yn("serious", "Serious"),
      pick("reason", "If serious, why", "Death", "Hospital", "Life-threatening", "Severe or permanent disability", "Cancer", "Birth defect", "Overdose", "Other"), date("phoned", "Date you phoned it in"), yn("fainted", "Did they faint")] },
  ];

  // the medicines in section 31 of the reasons to keep somebody out, and how many days they must be off them. I put in the ones a UK clinic is likely to see
  const WASHOUT = { phenytoin: 14, carbamazepine: 14, lamotrigine: 14, gabapentin: 14, valproate: 14, phenobarbital: 30, doxazosin: 14, clonidine: 14, prazosin: 14, methyldopa: 14, verapamil: 14, diltiazem: 14,
    nifedipine: 14, propranolol: 14, atenolol: 14, metoprolol: 14, sotalol: 14, donepezil: 30, metoclopramide: 14, baclofen: 14, selegiline: 30, phenelzine: 30, trihexyphenidyl: 14, oxybutynin: 14,
    trazodone: 30, venlafaxine: 30, haloperidol: 14, risperidone: 14, diazepam: 14, chlordiazepoxide: 14, zolpidem: 3, temazepam: 3, promethazine: 3, prochlorperazine: 3, cetirizine: 7, methylphenidate: 30, lithium: 14, tamoxifen: 30,
    sertraline: 30, fluoxetine: 30, paroxetine: 30, mirtazapine: 30, amitriptyline: 30, nortriptyline: 30, prednisone: 14, dexamethasone: 14, theophylline: 14, famotidine: 7, ranitidine: 7, cimetidine: 7, fentanyl: 7 };
  const ALLOWED = ["amlodipine", "nicardipine"];

  root.STUDY = { VISITS, FORMS, JOIN, KEEP_OUT, HACHINSKI, WASHOUT, ALLOWED, SCORES, version: "Plan version (c)" };
})(typeof module === "undefined" ? window : module.exports);
