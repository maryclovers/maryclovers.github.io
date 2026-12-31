// the checks. each one has a number, where it comes from, and what the nurse reads.
//   stop   it cannot be right, so it will not save
//   ask    it could be right, so it saves and asks somebody to look
//   act    the plan says do something now
//   no     the patient cannot join
// "mine" means the plan does not say it and I put it in because it is common sense
(function (root) {
  const S = root.STUDY || require("./study.js").STUDY;
  const day = 86400000;
  const D = (x) => (x ? new Date(x.length === 10 ? x + "T12:00" : x).getTime() : NaN);
  const days = (a, b) => Math.round((D(b) - D(a)) / day);
  const has = (v) => v !== undefined && v !== null && v !== "";
  const outside = (v, lo, hi) => has(v) && (v < lo || v > hi);

  // v is the form being saved, p is everything saved so far, at is the visit, now is today
  const get = (p, visit, form) => p.data?.[visit]?.[form] || {};
  const list = (p, form) => Object.values(p.data || {}).flatMap((v) => v[form]?.rows || []);
  const start = (p) => get(p, "3", "visit").date;
  const order = S.VISITS.map((v) => v.id);
  const hachinski = (f) => S.HACHINSKI.reduce((t, [, pts], i) => t + (f[`h${i + 1}`] === "yes" ? pts : 0), 0);
  const age = (born, on) => { const b = new Date(born), o = new Date(on); return o.getFullYear() - b.getFullYear() - (o < new Date(new Date(born).setFullYear(o.getFullYear())) ? 1 : 0); };
  const EVERY = [0, 1, 3];

  const C = [];
  const check = (id, form, kind, from, words, test) => C.push({ id, form, kind, from, words, test });

  check(1, "visit", "stop", "mine", "That date has not happened yet.", (v, c) => D(v.date) > c.now);
  check(2, "visit", "stop", "mine", "That is before an earlier visit.", (v, c) => order.slice(0, order.indexOf(c.at)).some((e) => has(get(c.p, e, "visit").date) && D(v.date) < D(get(c.p, e, "visit").date)));
  check(3, "visit", "ask", "SoE, and the 7 days is mine", "This visit is more than 7 days away from when the plan wants it.", (v, c) => { const w = S.VISITS.find((x) => x.id === c.at).week; return w > 0 && has(start(c.p)) && Math.abs(days(start(c.p), v.date) - w * 7) > 7; });
  check(4, "consent", "stop", "S3.4.1", "Both the patient (or their legal representative) and the carer have to sign before anything else happens.", (v) => v.patient === "no" || v.carer === "no");
  check(5, "consent", "stop", "S3.4.1", "Consent is dated after the first visit. Nothing can be done to them before they sign.", (v, c) => has(get(c.p, "1", "visit").date) && D(v.date) > D(get(c.p, "1", "visit").date));
  check(6, "person", "no", "S3.4.2.1 [1]", "They are under 50.", (v, c) => has(v.born) && has(get(c.p, "1", "consent").date) && age(v.born, get(c.p, "1", "consent").date) < 50);
  check(7, "person", "no", "S3.4.2.1 [1]", "Women have to be past the menopause to join.", (v) => v.sex === "Female" && v.menopause === "no");
  check(8, "person", "ask", "mine", "That makes them over 100. Is the year right?", (v, c) => has(v.born) && age(v.born, c.now) > 100);
  check(9, "mmse", "stop", "attachment LZZT.6", "The memory test only goes from 0 to 30.", (v) => outside(v.total, 0, 30));
  check(10, "mmse", "no", "S3.4.2.1 [3]", "The score has to be between 10 and 23 to join.", (v) => has(v.total) && v.total >= 0 && v.total <= 30 && outside(v.total, 10, 23));
  check(11, "hachinski", "no", "S3.4.2.1 [4]", "The Hachinski score is over 4.", (v) => hachinski(v) > 4);
  check(12, "scan", "no", "S3.4.2.1 [5]", "The brain scan is more than a year old, so they need a new one.", (v, c) => has(v.date) && days(v.date, get(c.p, "1", "visit").date || new Date(c.now).toISOString()) > 365);
  check(13, "scan", "no", "S3.4.2.1 [5]", "The scan does not fit Alzheimer's.", (v) => v.fits === "no");
  check(14, "eligible", "no", "S3.4.2.1", "One of the things that must be yes is a no.", (v) => S.JOIN.some(([k]) => v[k] === "no"));
  check(15, "eligible", "no", "S3.4.2.2", "One of the things that must be no is a yes.", (v) => S.KEEP_OUT.some(([k]) => v[k] === "yes"));
  check(16, "eligible", "ask", "S3.4.2.1 [3] and [4]", "This does not agree with the scores you already put in.", (v, c) => {
    const m = get(c.p, "1", "mmse").total, h = get(c.p, "1", "hachinski");
    return (has(m) && has(v.i3) && (v.i3 === "yes") !== (m >= 10 && m <= 23)) || (has(h.h1) && has(v.i4) && (v.i4 === "yes") !== (hachinski(h) <= 4)); });
  check(17, "random", "stop", "S3.4.2.3", "They have not passed every joining question, so they cannot get a study number.", (v, c) => { const e = get(c.p, "1", "eligible"); return ![...S.JOIN.map(([k]) => e[k] === "yes"), ...S.KEEP_OUT.map(([k]) => e[k] === "no")].every(Boolean); });
  check(18, "random", "stop", "S3.4.1", "There is no signed consent.", (v, c) => !has(get(c.p, "1", "consent").date));
  check(19, "random", "stop", "SoE", "The first visit's blood tests, ECG and exam have to be in first.", (v, c) => ["blood", "ecg", "exam"].some((f) => !Object.keys(get(c.p, "1", f)).length));
  check(20, "vitals", "stop", "mine", "The top number has to be higher than the bottom one.", (v) => EVERY.some((n) => has(v[`sys${n}`]) && has(v[`dia${n}`]) && v[`sys${n}`] <= v[`dia${n}`]));
  check(21, "vitals", "ask", "mine", "That blood pressure is unusual. Is it typed right?", (v) => EVERY.some((n) => outside(v[`sys${n}`], 80, 220) || outside(v[`dia${n}`], 40, 130)));
  check(22, "vitals", "ask", "mine", "That pulse is unusual. Is it typed right?", (v) => EVERY.some((n) => outside(v[`pulse${n}`], 40, 140)));
  check(23, "vitals", "no", "S3.4.2.2 [17]", "Resting pulse under 50 or over 100 keeps them out.", (v, c) => c.at === "1" && outside(v.pulse0, 50, 100));
  check(24, "vitals", "stop", "mine", "That looks like Fahrenheit. This box is Celsius.", (v) => v.temp >= 90 && v.temp <= 110);
  check(25, "vitals", "ask", "mine", "That temperature is unusual. Is it typed right?", (v) => outside(v.temp, 35, 39) && !(v.temp >= 90 && v.temp <= 110));
  check(26, "vitals", "ask", "mine, because the plan watches for fainting", "The top number dropped by 20 or more when they stood up. Ask if they felt dizzy.", (v) => [1, 3].some((n) => has(v.sys0) && has(v[`sys${n}`]) && v.sys0 - v[`sys${n}`] >= 20));
  check(27, "exam", "ask", "mine", "That weight or height is unusual. Is it typed right?", (v) => outside(v.weight, 35, 160) || outside(v.height, 130, 205));
  check(28, "exam", "ask", "mine", "The weight changed by more than 10% since the last exam.", (v, c) => { const b = order.slice(0, order.indexOf(c.at)).map((e) => get(c.p, e, "exam").weight).filter(has).pop(); return has(b) && has(v.weight) && Math.abs(v.weight - b) / b > 0.1; });
  check(29, "exam", "stop", "mine", "Say what was found.", (v) => v.result === "Something found" && !has(v.found));
  check(30, "ecg", "no", "S3.4.2.2 [16]", "A heart rate of 50 or less on the first ECG keeps them out.", (v, c) => c.at === "1" && has(v.rate) && v.rate <= 50);
  check(31, "ecg", "ask", "mine", "That heart rate is unusual. Is it typed right?", (v) => outside(v.rate, 40, 140));
  check(32, "monitorOff", "ask", "S3.9.3.4.2", "It needs at least 8 hours, with 3 of them asleep, to be any use.", (v) => outside(v.hours, 8, 1e9) || outside(v.sleep, 3, 1e9));
  check(33, "monitorOff", "stop", "mine", "More hours asleep than it recorded.", (v) => has(v.sleep) && has(v.hours) && v.sleep > v.hours);
  check(34, "blood", "act", "S3.9.3.3", "ALT is over 120. Test again every week.", (v) => v.alt > 120 && v.alt <= 400 && !(v.ggt > 500 || v.alp > 500));
  check(35, "blood", "act", "S3.9.3.3", "The liver results are very high. Test again within 2 days and tell the sponsor.", (v) => v.alt > 400 || (v.alt > 120 && (v.ggt > 500 || v.alp > 500)));
  check(36, "blood", "act", "S3.9.3.4", "Eosinophils are over 1.5. Test every 2 weeks and tell the medical monitor.", (v, c) => order.indexOf(c.at) >= 2 && v.eos > 1.5);
  check(37, "blood", "act", "S3.9.3.4", "Eosinophils are over 0.6. Repeat the blood count at every visit until it settles.", (v, c) => order.indexOf(c.at) >= 2 && v.eos > 0.6 && v.eos <= 1.5);
  check(38, "blood", "ask", "mine", "One of these is so far out it may be a typing mistake.", (v) => outside(v.sodium, 110, 170) || outside(v.potassium, 2, 8) || outside(v.hb, 5, 22) || outside(v.glucose, 20, 800) || outside(v.alt, 0, 5000));
  check(39, "blood1", "no", "S3.4.2.2 [28]", "Folate or B12 is outside the limits in the plan.", (v) => (has(v.folate) && (v.folate < 2 || (v.folate > 25 && v.vitamins !== "yes"))) || (has(v.b12) && (v.b12 < 130 || (v.b12 > 900 && v.vitamins !== "yes"))));
  check(40, "blood1", "no", "S3.4.2.2 [28]", "TSH is outside the limits in the plan.", (v) => (v.thyroid === "yes" ? outside(v.tsh, 0.03, 6.2) : outside(v.tsh, 0.32, 5)));
  check(41, "blood1", "ask", "S3.4.2.2 [29]", "A positive syphilis screen needs the second test, and it keeps them out unless something else explains it.", (v) => v.syphilis === "Positive");
  check(42, "a1c", "no", "S3.4.2.2 [30]", "HbA1c over 9.5% keeps them out.", (v) => v.value > 9.5);
  check(43, "a1c", "ask", "S3.4.2.2 [30]", "They need an HbA1c, because they are diabetic or their glucose was over 200.", (v, c) => !has(v.value) && (v.diabetic === "yes" || get(c.p, "1", "blood").glucose > 200));
  check(44, "plasma", "stop", "S3.9.2", "Without the exact time, the drug level is no use.", (v) => !has(v.taken) || v.taken.length < 16);
  check(45, "plasma", "ask", "S3.9.2", "The patch went on after the blood was taken, or more than 2 days before it. Check both times.", (v, c) => c.at !== "3" && has(v.patch) && has(v.taken) && (D(v.patch) > D(v.taken) || D(v.taken) - D(v.patch) > 2 * day));
  check(46, "drug", "stop", "mine", "They cannot bring back more than they were given.", (v) => has(v.back) && has(v.lastOut) && v.back > v.lastOut);
  check(47, "drug", "act", "S3.6", "The dose was cut or missed in the last 24 hours, so this visit should be moved.", (v, c) => v.reduced === "yes" && c.at !== "ET");
  check(48, "drug", "act", "S3.6", "A patch came off on 3 or more days this month. Tell the research doctor.", (v) => v.replaced >= 3);
  check(49, "adas", "stop", "attachment LZZT.2", "The first 11 parts go from 0 to 70, and all 14 from 0 to 90.", (v) => outside(v.eleven, 0, 70) || outside(v.all, 0, 90));
  check(50, "adas", "stop", "attachment LZZT.2", "All 14 parts cannot be less than the first 11, or more than 20 above them.", (v) => has(v.eleven) && has(v.all) && (v.all < v.eleven || v.all > v.eleven + 20));
  check(51, "cibic", "stop", "attachment LZZT.3", "This score is a whole number from 1 to 7.", (v) => has(v.score) && (outside(v.score, 1, 7) || v.score % 1));
  check(52, "dad", "stop", "mine", "A percent goes from 0 to 100.", (v) => outside(v.score, 0, 100));
  check(53, "npi", "stop", "the analysis plan, 14.1", "This score goes from 0 to 108.", (v) => outside(v.score, 0, 108));
  const dates = (v) => (v.rows || []).some((r) => has(r.start) && has(r.stop) && D(r.stop) < D(r.start));
  const both = (v) => (v.rows || []).some((r) => r.ongoing === "yes" && has(r.stop));
  check(54, "events", "stop", "mine", "It stopped before it started.", dates);
  check(55, "events", "stop", "mine", "It cannot be still going on and have a stop date.", both);
  check(56, "events", "ask", "S3.9.3.2", "This started before they signed consent, so it belongs in past illnesses.", (v, c) => (v.rows || []).some((r) => has(r.start) && D(r.start) < D(get(c.p, "1", "consent").date)));
  check(57, "events", "stop", "S3.9.3.2.2", "Serious needs a reason, such as death, hospital or life-threatening.", (v) => (v.rows || []).some((r) => r.serious === "yes" && !has(r.reason)));
  check(58, "events", "act", "S3.9.3.2.1", "Serious. Phone it in now, then put the date you did it.", (v) => (v.rows || []).some((r) => r.serious === "yes" && !has(r.phoned)));
  check(59, "events", "act", "S3.9.3.4.2", "They fainted. The research doctor has to know straight away.", (v) => (v.rows || []).some((r) => r.fainted === "yes" && !has(r.phoned)));
  check(60, "events", "ask", "S3.9.3.2.2", "A death or a hospital stay is always serious.", (v) => (v.rows || []).some((r) => ["Death", "Hospital"].includes(r.reason) && r.serious !== "yes"));
  check(61, "meds", "stop", "mine", "It stopped before it started.", dates);
  check(62, "meds", "stop", "mine", "They cannot still be taking it and have stopped.", both);
  check(63, "meds", "ask", "S3.4.2.2 [31]", "That medicine is on the plan's list, and they have not been off it long enough.", (v, c) => (v.rows || []).some((r) => {
    const name = Object.keys(S.WASHOUT).find((m) => (r.name || "").toLowerCase().includes(m));
    const joins = start(c.p) || new Date(c.now).toISOString().slice(0, 10);
    return name && (r.ongoing === "yes" || !has(r.stop) || days(r.stop, joins) < S.WASHOUT[name]); }));
  check(64, "consent", "stop", "mine", "Put the date it was signed.", (v) => !has(v.date));

  const run = (form, at, v, p, now = Date.now()) => C.filter((c) => c.form === form).filter((c) => { try { return c.test(v, { p, at, now }); } catch { return false; } });
  // what the plan wants at a visit that has not been filled in yet
  const missing = (p, at) => S.FORMS.filter((f) => f.at.includes(at) && !f.optional && !Object.keys(get(p, at, f.id)).length);
  root.CHECKS = { C, run, missing, hachinski, get, list };
})(typeof module === "undefined" ? window : module.exports);
