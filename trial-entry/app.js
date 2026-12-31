// the data entry page. the plan is in study.js and the checks are in checks.js, this only draws them and keeps the history.
(function (root) {
  const K = root.CHECKS || require("./checks.js").CHECKS;
  const S = () => root.STUDY || require("./study.js").STUDY;

  // ---- the part that saves things. no page needed, so the tests can use it too
  const same = (a, b) => JSON.stringify(a ?? "") === JSON.stringify(b ?? "");
  function save(p, at, form, values, { why = "", who = "You", now = Date.now() } = {}) {
    const clean = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== "" && v !== undefined && v !== null && !(Array.isArray(v) && !v.length)));
    const hits = K.run(form, at, clean, p, now), stops = hits.filter((h) => h.kind === "stop");
    if (stops.length) return { saved: false, hits: stops };
    const old = p.data[at]?.[form] || {};
    const changed = [...new Set([...Object.keys(old), ...Object.keys(clean)])].filter((k) => !same(old[k], clean[k]));
    if (!changed.length) return { saved: true, hits, changed };
    const overwriting = changed.filter((k) => old[k] !== undefined);
    if (overwriting.length && !why.trim()) return { saved: false, needWhy: true, hits: [] };
    (p.data[at] ||= {})[form] = clean;
    // nothing is ever rubbed out. the old value stays in here with who changed it, when and why
    for (const k of changed) p.log.push({ when: now, who, at, form, field: k, from: old[k], to: clean[k], why: old[k] === undefined ? "" : why });
    for (const key of Object.keys(p.answers)) if (key.startsWith(`${at}/${form}/`)) delete p.answers[key];
    return { saved: true, hits, changed };
  }
  function questions(p, now = Date.now()) {
    const out = [];
    for (const v of S().VISITS) for (const f of S().FORMS) {
      const saved = p.data[v.id]?.[f.id];
      if (saved) for (const c of K.run(f.id, v.id, saved, p, now)) out.push({ ...c, at: v.id, key: `${v.id}/${f.id}/${c.id}`, answer: p.answers[`${v.id}/${f.id}/${c.id}`] });
    }
    return out;
  }
  function answer(p, key, words, { who = "You", now = Date.now() } = {}) {
    if (!words.trim()) return false;
    p.answers[key] = words;
    const [at, form, id] = key.split("/");
    p.log.push({ when: now, who, at, form, field: `question ${id}`, to: "It is right", why: words });
    return true;
  }
  // the plan changes. new visits go in, and everything already saved stays exactly where it was
  function changePlan(study) {
    const V = study.VISITS;
    if (V.some((v) => v.id === "3.5")) return study;
    V.splice(3, 0, { id: "3.5", week: null, name: "Extra visit, second monitor on", added: true });
    V.splice(V.findIndex((v) => v.id === "7"), 0, { id: "6", week: null, name: "Visit 6, second monitor off", added: true });
    V.push({ id: "extra", week: null, name: "Any other visit", added: true });
    for (const f of study.FORMS) {
      if (["visit", "vitals", "events"].includes(f.id)) f.at.push("3.5", "6", "extra");
      if (f.id === "monitorOn") f.at.push("3.5");
      if (f.id === "monitorOff") f.at.push("6");
    }
    study.version = "Plan with the two extra visits";
    return study;
  }
  const blank = (id) => ({ id, data: {}, log: [], answers: {} });
  root.ENTRY = { save, questions, answer, changePlan, blank };
  if (typeof document === "undefined") return;

  // ---- two made-up patients to look at
  const J = Object.fromEntries(root.STUDY.JOIN.map(([k]) => [k, "yes"])), N = Object.fromEntries(root.STUDY.KEEP_OUT.map(([k]) => [k, "no"]));
  const bp = (a, b, c, d, e, f, g, h, i, t) => ({ sys0: a, dia0: b, pulse0: c, sys1: d, dia1: e, pulse1: f, sys3: g, dia3: h, pulse3: i, temp: t });
  const screened = () => ({ visit: { date: "2026-10-05" }, consent: { date: "2026-10-05", patient: "yes", carer: "yes" }, person: { born: "1948-03-14", sex: "Female", menopause: "yes" },
    hachinski: { ...Object.fromEntries(root.STUDY.HACHINSKI.map((_, i) => [`h${i + 1}`, "no"])), h9: "yes" }, mmse: { total: 19 }, exam: { height: 161, weight: 64.5, result: "Normal" }, history: { rows: [{ what: "High blood pressure", year: 2009, ongoing: "yes" }] },
    habits: { cigarettes: 0, alcohol: 2, caffeine: 4 }, xray: { date: "2026-10-05", result: "Normal" }, scan: { date: "2026-03-02", type: "MRI", fits: "yes" }, eligible: { ...J, ...N }, vitals: bp(138, 78, 68, 134, 80, 72, 136, 80, 71, 36.6),
    ecg: { date: "2026-10-05", rate: 66, result: "Normal" }, patch: { worn: "yes", ok: "yes" }, blood: { date: "2026-10-05", alt: 18, ggt: 22, alp: 71, eos: 0.15, glucose: 98, hb: 13.4, sodium: 140, potassium: 4.2 },
    blood1: { folate: 9.1, b12: 410, tsh: 1.8, vitamins: "no", thyroid: "no", syphilis: "Negative" }, urine: { date: "2026-10-05", protein: "Negative", glucose: "Negative", blood: "Negative" },
    meds: { rows: [{ name: "Amlodipine 5mg", start: "2009-06-01", ongoing: "yes", why: "Blood pressure" }] }, events: { rows: [{ what: "None" }] } });
  const patients = { "001": blank("001"), "002": blank("002"), "003": blank("003") };
  patients["001"].data = { 1: screened(), 2: { visit: { date: "2026-10-16" }, vitals: bp(136, 80, 66, 130, 78, 74, 134, 80, 70, 36.5), monitorOn: { on: "2026-10-16T09:10" }, events: { rows: [{ what: "None" }] } },
    3: { visit: { date: "2026-10-19" }, random: { date: "2026-10-19", number: "701-1001" }, vitals: bp(140, 82, 70, 136, 80, 75, 138, 82, 72, 36.7), monitorOff: { off: "2026-10-19T09:00", hours: 23.5, sleep: 7 } } };
  const p2 = screened();
  Object.assign(p2, { vitals: bp(152, 84, 62, 128, 78, 80, 146, 82, 74, 36.9), meds: { rows: [{ name: "Oxybutynin 5mg", start: "2025-01-10", stop: "2026-10-12", why: "Bladder" }] }, eligible: { ...J, i3: "no", ...N } });
  patients["002"].data = { 1: p2 };
  delete p2.scan; delete p2.xray;

  const $ = (s) => document.querySelector(s);
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); for (const [k, v] of Object.entries(props)) if (k.includes("-") || k === "for") e.setAttribute(k, v); e.append(...kids.filter((k) => k !== null && k !== undefined)); return e; };
  let who = "001", at = "3", open = null;
  const P = () => patients[who], study = root.STUDY;
  const LABEL = { stop: "It will not save", ask: "Check this", act: "Do this now", no: "They cannot join" };

  function drawVisits() {
    $("#visits").replaceChildren(...study.VISITS.map((v) => {
      const want = study.FORMS.filter((f) => f.at.includes(v.id) && !f.optional).length, left = K.missing(P(), v.id).length;
      const b = el("button", { type: "button", "aria-pressed": String(v.id === at) }, el("b", {}, v.name), el("span", {}, left === want ? "" : left ? `${want - left} of ${want}` : "Done"));
      b.onclick = () => { at = v.id; open = null; draw(); };
      return el("li", { className: v.added ? "new" : "" }, b);
    }));
  }
  function drawForms() {
    const v = study.VISITS.find((x) => x.id === at);
    $("#here h3").textContent = v.name;
    $("#forms").replaceChildren(...study.FORMS.filter((f) => f.at.includes(at)).map((f) => {
      const done = Object.keys(K.get(P(), at, f.id)).length > 0;
      const b = el("button", { type: "button", "aria-expanded": String(open === f.id) }, el("b", {}, f.name), el("span", {}, done ? "Saved" : f.optional ? "If needed" : ""));
      b.onclick = () => { open = open === f.id ? null : f.id; drawForms(); };
      return el("li", {}, b, open === f.id ? drawForm(f) : null);
    }));
  }
  function field(f, x, value, prefix) {
    const id = `${prefix}-${x.id}`;
    let input;
    if (x.type === "yn" || x.type === "pick") {
      const opts = x.type === "yn" ? [["yes", "Yes"], ["no", "No"]] : x.options.map((o) => [o, o]);
      input = el("select", { id }, el("option", { value: "" }, ""), ...opts.map(([v, t]) => el("option", { value: v, selected: v === value }, t)));
    } else input = el("input", { id, type: { num: "text", date: "date", datetime: "datetime-local", text: "text" }[x.type], value: value ?? "", inputMode: x.type === "num" ? "decimal" : "" });
    input.dataset.f = x.id; input.dataset.t = x.type;
    return el("div", { className: "f" }, el("label", { for: id }, x.label + (x.unit ? ` (${x.unit})` : "")), input);
  }
  const readField = (i) => { const v = i.value.trim(); return i.dataset.t === "num" && v !== "" ? (Number.isFinite(Number(v)) ? Number(v) : NaN) : v; };
  function drawForm(f) {
    const saved = K.get(P(), at, f.id), box = el("form", { className: "form", noValidate: true }), rows = el("div");
    const addRow = (r = {}) => rows.append(el("fieldset", {}, ...f.fields.map((x) => field(f, x, r[x.id], `${f.id}-${rows.children.length}`))));
    if (f.many) { (saved.rows?.length ? saved.rows : [{}]).forEach(addRow); const more = el("button", { type: "button", className: "plain" }, "Add another"); more.onclick = () => addRow(); box.append(rows, more); }
    else { let group = null; for (const x of f.fields) { if (x.group && x.group !== group) box.append(el("p", { className: "group" }, group = x.group)); box.append(field(f, x, saved[x.id], f.id)); } }
    if (f.id === "hachinski") box.append(el("p", { className: "sum", id: "sum" }));
    const say = el("div", { className: "say", "aria-live": "polite" }), why = el("div", { className: "why", hidden: true }, el("label", { for: "why" }, "You are changing something already saved. Why?"), el("input", { id: "why", type: "text" }));
    box.append(say, why, el("button", { type: "submit" }, "Save"));
    const values = () => f.many ? { rows: [...rows.children].map((s) => Object.fromEntries([...s.querySelectorAll("[data-f]")].map((i) => [i.dataset.f, readField(i)]).filter(([, v]) => v !== ""))).filter((r) => Object.keys(r).length) }
      : Object.fromEntries([...box.querySelectorAll("[data-f]")].map((i) => [i.dataset.f, readField(i)]).filter(([, v]) => v !== ""));
    const show = (hits) => say.replaceChildren(...hits.map((h) => el("p", { className: h.kind }, el("strong", {}, LABEL[h.kind] + ". "), h.words)));
    box.oninput = () => { if (f.id === "hachinski") { const t = K.hachinski(values()); box.querySelector("#sum").textContent = `Score ${t}`; } };
    box.oninput();
    box.onsubmit = (e) => {
      e.preventDefault();
      const v = values();
      if (Object.values(v).some((x) => typeof x === "number" && Number.isNaN(x)) || v.rows?.some((r) => Object.values(r).some((x) => typeof x === "number" && Number.isNaN(x)))) return show([{ kind: "stop", words: "One of the number boxes has something in it that is not a number." }]);
      if (!f.many && !Object.keys(v).length) return show([{ kind: "stop", words: "There is nothing to save yet." }]);
      const r = save(P(), at, f.id, v, { why: box.querySelector("#why").value });
      if (r.needWhy) { why.hidden = false; why.querySelector("input").focus(); return; }
      if (!r.saved) return show(r.hits);
      if (r.hits.length) { drawVisits(); drawSide(); show(r.hits); say.prepend(el("p", {}, el("strong", {}, "Saved."))); why.hidden = true; why.querySelector("input").value = ""; }
      else { open = null; draw(); }
    };
    return box;
  }
  const time = (t) => new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  function drawSide() {
    const q = questions(P()), waiting = q.filter((x) => !x.answer);
    $("#count").textContent = waiting.length ? `${waiting.length} to look at` : "Nothing to look at";
    $("#questions").replaceChildren(...waiting.map((x) => {
      const form = study.FORMS.find((f) => f.id === x.form), v = study.VISITS.find((y) => y.id === x.at);
      const go = el("button", { type: "button", className: "plain" }, "Open the form"), ok = el("button", { type: "button", className: "plain" }, "It is right");
      const li = el("li", { className: x.kind }, el("small", {}, `${v.name}. ${form.name}`), el("p", {}, el("strong", {}, LABEL[x.kind] + ". "), x.words), el("small", {}, x.from.startsWith("mine") ? "My own check" : `From the plan, ${x.from}`), el("div", { className: "acts" }, go, x.kind === "ask" ? ok : null));
      go.onclick = () => { at = x.at; open = x.form; draw(); $("#here").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }); };
      ok.onclick = () => { const i = el("input", { type: "text", "aria-label": "How do you know it is right?", placeholder: "How do you know?" }), b = el("button", { type: "button", className: "plain" }, "Save the answer"); b.onclick = () => { if (answer(P(), x.key, i.value)) drawSide(); else i.focus(); }; li.querySelector(".acts").replaceChildren(i, b); i.focus(); };
      return li;
    }));
    const label = (l) => { const f = study.FORMS.find((x) => x.id === l.form); return l.field === "rows" ? f.name : l.field.startsWith("question") ? `${f.name}, ${l.field}` : f.fields.find((x) => x.id === l.field)?.label || l.field; };
    const show = (v) => v === undefined ? "blank" : typeof v === "object" ? `${v.length} ${v.length === 1 ? "line" : "lines"}` : String(v);
    $("#log").replaceChildren(...(P().log.length ? P().log.slice().reverse().slice(0, 40).map((l) => el("li", {}, el("small", {}, `${time(l.when)}, ${l.who}`), el("p", {}, `${label(l)}: ${l.from === undefined ? "" : show(l.from) + " → "}${show(l.to)}`), l.why ? el("small", {}, `Why: ${l.why}`) : null)) : [el("li", {}, el("p", { className: "soft" }, "Save or change something and it shows up here."))]));
  }
  function draw() {
    document.querySelectorAll("#who button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.who === who));
    drawVisits(); drawForms(); drawSide();
  }
  document.querySelectorAll("#who button").forEach((b) => (b.onclick = () => { who = b.dataset.who; at = who === "001" ? "3" : "1"; open = null; draw(); }));

  // the four things to try at the top use the same checks as the real forms
  const TRY = { f: ["vitals", "4", { temp: 98.6 }], swap: ["vitals", "4", { sys0: 82, dia0: 138 }], pulse: ["vitals", "1", { pulse0: 44 }], fall: ["events", "4", { rows: [{ what: "Fell in the bathroom", serious: "yes", reason: "Hospital" }] }] };
  document.querySelectorAll("#try button").forEach((b) => (b.onclick = () => {
    document.querySelectorAll("#try button").forEach((o) => o.setAttribute("aria-pressed", o === b));
    const [form, visit, v] = TRY[b.dataset.t], h = K.run(form, visit, v, { data: {} })[0];
    $("#told").replaceChildren(el("span", {}, `${LABEL[h.kind]}. `), h.words);
  }));
  $("#change").onclick = () => { changePlan(study); $("#change").disabled = true; $("#changed").textContent = "Three new places are in the list, and nothing that was already saved has moved."; draw(); };
  draw();
})(typeof module === "undefined" ? window : module.exports);
