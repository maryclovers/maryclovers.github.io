// the evening diary. everything it knows is in localStorage on this phone.
// the rules are at the top so that changing one does not mean reading the rest.
const OPENS = 18;              // 6 in the evening
const LATE_UNTIL = 12;         // noon the next day
const WORSE_BY = 2;            // points worse than last time before i ask what changed
const RING_AT = 8;
const TEAM = "the trial team on the number on your card";

// visitors turn up in the afternoon and the diary is shut, so adding ?evening to the address pretends it is 7 o'clock
const pretend = new URLSearchParams(location.search).has("evening");
const rightNow = () => { const d = new Date(); if (pretend) d.setHours(19); return d; };

const main = document.getElementById("main");

const store = {
  read(name, fallback) {
    try { return JSON.parse(localStorage.getItem("diary." + name)) ?? fallback; } catch { return fallback; }
  },
  write(name, value) { localStorage.setItem("diary." + name, JSON.stringify(value)); },
  clear(name) { localStorage.removeItem("diary." + name); },
};

const pad = n => String(n).padStart(2, "0");
const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;   // the patient's own day, not London's or UTC's
const inWords = key => new Date(key + "T12:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
const entries = () => store.read("entries", []);
const done = day => entries().some(e => e.day === day);

// which evening is this entry about? tonight, last night, or nothing right now
function whichDay(now = rightNow()) {
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
  if (now.getHours() >= OPENS) return done(dayKey(now)) ? null : { day: dayKey(now), late: false };
  if (now.getHours() < LATE_UNTIL && !done(dayKey(yesterday))) return { day: dayKey(yesterday), late: true };
  return null;
}

const lastBefore = day => entries().filter(e => e.day < day).sort((a, b) => a.day < b.day ? 1 : -1)[0];
const gotWorse = (a, day) => { const last = lastBefore(day); return last && a.itching !== undefined && a.itching - last.itching >= WORSE_BY; };

const QUESTIONS = [
  { id: "itching", kind: "scale", ask: "How bad was the itching today?", hint: "0 is no itching. 10 is the worst you can imagine." },
  { id: "changed", kind: "text", ask: "It is worse than last time. What changed?", hint: "Anything you noticed. A few words is fine.", when: gotWorse },
  { id: "sleep", kind: "scale", ask: "How well did you sleep last night?", hint: "0 is not at all. 10 is very well." },
  { id: "patch", kind: "choice", ask: "Did you put on today's patch?", options: ["Yes", "No"] },
  { id: "patchTime", kind: "time", ask: "What time did you put it on?", when: a => a.patch === "Yes" },
  { id: "whyNot", kind: "choice", ask: "What stopped you?", options: ["I forgot", "I ran out", "My skin was too sore", "Something else"], when: a => a.patch === "No" },
  { id: "breathing", kind: "choice", ask: "Do you have trouble breathing or a swollen face right now?", options: ["No", "Yes"] },
];
const showing = (a, day) => QUESTIONS.filter(q => !q.when || q.when(a, day));

function answerIsGood(q, value) {
  if (q.kind === "scale") return Number.isInteger(value) && value >= 0 && value <= 10;
  if (q.kind === "choice") return q.options.includes(value);
  if (q.kind === "time") return /^([01]\d|2[0-3]):[0-5]\d$/.test(value ?? "");
  return typeof value === "string" && value.trim() !== "";
}

const el = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstChild; };
const safe = text => String(text).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function question(q) {
  const hint = q.hint ? `<p class="hint" id="${q.id}-hint">${q.hint}</p>` : "";
  const by = q.hint ? `aria-describedby="${q.id}-hint"` : "";
  if (q.kind === "text" || q.kind === "time") {
    const field = q.kind === "text" ? `<textarea id="${q.id}" rows="3" maxlength="500" ${by}></textarea>` : `<input type="time" id="${q.id}" ${by}>`;
    return el(`<div class="box" data-q="${q.id}"><label for="${q.id}"><h2>${q.ask}</h2></label>${hint}${field}</div>`);
  }
  const options = q.kind === "scale" ? [...Array(11).keys()] : q.options;
  return el(`<fieldset data-q="${q.id}" ${by}><legend>${q.ask}</legend>${hint}<div class="${q.kind}">` +
    options.map(o => `<label><input type="radio" name="${q.id}" value="${o}">${o}</label>`).join("") + `</div></fieldset>`);
}

function showForm(slot) {
  let a = store.read("draft", {});
  if (a.day !== slot.day) a = { day: slot.day };        // a draft from another evening must not fill in this one
  main.replaceChildren(el(`<h1 tabindex="-1">${slot.late ? "Last night's diary" : "Tonight's diary"}</h1>`), el(`<p>${inWords(slot.day)}${slot.late ? ". You can fill this in until 12 noon." : ""}</p>`));
  const form = el(`<form novalidate></form>`);
  QUESTIONS.forEach(q => {
    const box = question(q);
    form.append(box);
    if (a[q.id] === undefined) return;
    if (q.kind === "scale" || q.kind === "choice") { const r = [...box.querySelectorAll("input")].find(i => i.value === String(a[q.id])); if (r) r.checked = true; }
    else box.querySelector("textarea,input").value = a[q.id];
  });
  // the warning sits right under the breathing question. somebody who cannot breathe is not going to finish the form first
  const warning = el(`<div></div>`);
  form.append(warning, el(`<button type="submit">Check my answers</button>`));
  const refresh = () => {
    QUESTIONS.forEach(q => { form.querySelector(`[data-q=${q.id}]`).hidden = !!q.when && !q.when(a, slot.day); });
    if (warning.innerHTML !== urgent(a)) warning.innerHTML = urgent(a);
  };
  const keep = event => {
    const q = QUESTIONS.find(q => q.id === (event.target.name || event.target.id));
    a[q.id] = q.kind === "scale" ? Number(event.target.value) : event.target.value;
    form.querySelector(`[data-q=${q.id}] .problem`)?.remove();
    store.write("draft", a);
    refresh();
  };
  form.addEventListener("input", keep);
  form.addEventListener("submit", event => {
    event.preventDefault();
    form.querySelectorAll(".problem").forEach(p => p.remove());
    const gaps = showing(a, slot.day).filter(q => !answerIsGood(q, a[q.id]));
    gaps.forEach(q => form.querySelector(`[data-q=${q.id}]`).append(el(`<p class="problem" role="alert">Please answer this one.</p>`)));
    if (gaps.length) { const first = form.querySelector(`[data-q=${gaps[0].id}]`); first.scrollIntoView({ block: "center" }); first.querySelector("input,textarea").focus({ preventScroll: true }); return; }
    showCheck(slot, a);
  });
  refresh();
  main.append(form);
  main.querySelector("h1").focus(); scrollTo(0, 0);
}

function urgent(a) {
  if (a.breathing === "Yes") return `<div class="urgent" role="alert"><h2>Ring 999 now</h2>Trouble breathing or a swollen face can be a serious reaction. Take the patch off. Do not wait for the trial team.</div>`;
  if (a.itching >= RING_AT) return `<div class="urgent" role="alert"><h2>Ring ${TEAM}</h2>Your itching is ${a.itching} out of 10. They want to know about that tonight.</div>`;
  return "";
}

function showCheck(slot, a) {
  // answers to questions that are no longer showing get dropped, so a patch time never turns up next to "No"
  const kept = Object.fromEntries(showing(a, slot.day).map(q => [q.id, typeof a[q.id] === "string" ? a[q.id].trim() : a[q.id]]));
  main.replaceChildren(el(`<div>${urgent(kept)}<h1 tabindex="-1">Is this right?</h1><dl>${showing(a, slot.day).map(q => `<dt>${q.ask}</dt><dd>${safe(kept[q.id])}</dd>`).join("")}</dl></div>`));
  const send = el(`<button type="button">Yes, send it</button>`), back = el(`<button type="button" class="plain">Change something</button>`);
  send.addEventListener("click", () => {
    const now = rightNow(), current = whichDay(now);
    if (!current || current.day !== slot.day) { store.clear("draft"); showStart("That diary has closed, so it was not sent."); return; }
    store.write("entries", [...entries(), { day: slot.day, late: current.late, sent: now.toISOString(), ...kept }]);
    store.clear("draft");
    showStart("Sent. Thank you.", kept);
  });
  back.addEventListener("click", () => showForm(slot));
  main.append(send, back);
  main.querySelector("h1").focus(); scrollTo(0, 0);
}

const COLUMNS = ["day", "late", "sent", "itching", "changed", "sleep", "patch", "patchTime", "whyNot", "breathing"];
function spreadsheet() {
  const cell = v => { v = v === undefined ? "" : String(v); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
  return [COLUMNS.join(","), ...entries().map(e => COLUMNS.map(c => cell(e[c])).join(","))].join("\r\n");
}

function showStart(message, justSent) {
  const slot = whichDay(), all = entries();
  main.replaceChildren(el(`<div>${justSent ? urgent(justSent) : ""}<h1 tabindex="-1">${message || (slot ? "Good evening" : "Nothing to fill in right now")}</h1></div>`));
  if (slot) { const go = el(`<button type="button">Fill in ${slot.late ? "last night's" : "tonight's"} diary</button>`); go.addEventListener("click", () => showForm(slot)); main.append(go); }
  else {
    main.append(el(`<p>Tonight's diary opens at 6 in the evening.</p>`));
    if (!pretend) main.append(el(`<p>Just looking around? <a href="?evening" style="color:inherit">Pretend it is 7 in the evening</a>.</p>`));
  }
  if (all.length) {
    main.append(el(`<h2 style="margin-top:2rem">Sent so far</h2>`), el(`<dl>${[...all].reverse().map(e => `<dt>${inWords(e.day)}${e.late ? ", sent late" : ""}</dt><dd>Itching ${e.itching}, sleep ${e.sleep}, patch ${e.patch.toLowerCase()}</dd>`).join("")}</dl>`));
    const save = el(`<button type="button" class="plain">Save a copy for the trial team</button>`);
    save.addEventListener("click", () => { const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([spreadsheet()], { type: "text/csv" })); link.download = "diary.csv"; link.click(); });
    main.append(save);
  }
  if (message) main.querySelector("h1").focus();
}

showStart();
