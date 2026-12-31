// everything on this page comes from the data at the bottom of index.html, which build_page.py makes
const D = JSON.parse(document.getElementById("data").textContent);
const $ = (id) => document.getElementById(id);
const day = (d) => new Date(d + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "long" });
const cap = (s) => s[0].toUpperCase() + s.slice(1);

function el(tag, words, cls) {
  const e = document.createElement(tag);
  if (words) e.textContent = words;
  if (cls) e.className = cls;
  return e;
}

// ---- the night ----
function draw() {
  const svg = $("night"), log = D.tests.bad_night.readings;
  const phone = innerWidth < 600, W = phone ? 372 : 760, long = W - (phone ? 48 : 110);  // a phone gets its own drawing, so the words stay readable
  svg.setAttribute("viewBox", `0 0 ${W} 300`);
  const x = (t) => (phone ? 28 : 44) + (t / 660) * long, y = (c) => 260 - (c / 16) * 240;
  const clock = (t) => { const m = 20 * 60 + t; return `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
  const make = (tag, at, words) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in at) e.setAttribute(k, at[k]); if (words) e.textContent = words; svg.append(e); return e; };
  make("rect", { x: x(0), y: y(8), width: long, height: y(2) - y(8), fill: "#e3f0e6" });
  make("text", { x: x(660) - 8, y: y(2) - 8, "text-anchor": "end" }, phone ? "2 to 8 degrees" : "where it should be, 2 to 8 degrees");
  for (const c of [0, 2, 8, 14]) make("text", { x: x(0) - 10, y: y(c) + 4, "text-anchor": "end" }, String(c));
  for (const t of phone ? [0, 240, 480] : [0, 120, 240, 360, 480, 600]) make("text", { x: x(t), y: 284, "text-anchor": t ? "middle" : "start" }, clock(t));
  make("line", { x1: x(0), x2: x(660), y1: y(0), y2: y(0), stroke: "#86868b" });
  const rang = D.tests.bad_night.would_have_rung;
  make("line", { x1: x(rang), x2: x(rang), y1: 20, y2: y(0), stroke: "#1d1d1f", "stroke-dasharray": "4 4" });
  make("text", { x: x(rang) + 8, y: 30, style: "fill:#1d1d1f" }, `${phone ? "the new alarm rings at" : "the new alarm would have rung at"} ${clock(rang)}`);
  make("polyline", { points: log.map(([t, c]) => `${x(t)},${y(c)}`).join(" "), fill: "none", stroke: "#1d1d1f", "stroke-width": 2.5, "stroke-linejoin": "round" });
  const dot = make("circle", { r: 6, fill: "#fff", stroke: "#0071e3", "stroke-width": 4, cx: x(660), cy: y(log.at(-1)[1]) });
  const show = (e) => {
    const box = svg.getBoundingClientRect(), t = ((e.clientX - box.left) / box.width * W - x(0)) / long * 660;
    const [at, c] = log[Math.max(0, Math.min(log.length - 1, Math.round(t / 5)))];
    dot.setAttribute("cx", x(at)); dot.setAttribute("cy", y(c));
    $("read").textContent = `${clock(at)}, ${c.toFixed(1)} degrees${c > 8 ? ", too warm" : ""}.`;
  };
  svg.style.touchAction = "pan-y";
  svg.addEventListener("pointermove", show);
  svg.addEventListener("pointerdown", show);
}

// ---- the 15 problems ----
const NEXT = { "reported": "contain it", "contained": "decide about the stock", "stock decided": "find the cause", "cause found": "agree the fix", "fix agreed": "do the fix", "fix done": "prove it worked", "proved": "close it" };

function open(p) {
  const box = $("one");
  box.replaceChildren(el("h3", p.title), el("p", `${cap(p.harm)}. ${p.where}. ${p.closed ? `Closed after ${p.days} days` : `Open for ${p.days} days`}${p.tries > 1 ? `, on try number ${p.tries}` : ""}.`, "soft"));
  const list = el("ol", "", "steps");
  for (const s of p.steps) {
    const li = el("li", "", s.step === "did not work" ? "bad" : "");
    li.append(el("strong", cap(s.step)), el("small", `${s.by}, ${D.people[s.by]}, ${day(s.on)}`), el("p", s.note));
    list.append(li);
  }
  if (!p.closed) {
    const li = el("li", "", "next");
    li.append(el("strong", `Next, ${NEXT[p.last]}`));
    if (p.late_because) li.append(el("p", p.late_because));
    list.append(li);
  }
  box.append(list);
}

for (const p of D.problems) {
  const li = el("li"), b = el("button");
  b.type = "button";
  b.append(el("b", p.title), el("span", p.closed ? "closed" : `next, ${NEXT[p.last]}`));
  b.setAttribute("aria-pressed", p.n === 1);
  b.addEventListener("click", () => {
    document.querySelectorAll("#rows button").forEach((o) => o.setAttribute("aria-pressed", o === b));
    open(p);
    if (matchMedia("(max-width:61.9rem)").matches) $("one").scrollIntoView({ block: "start" });
  });
  li.append(b);
  $("rows").append(li);
}

// ---- what would you do first ----
for (const b of document.querySelectorAll("#first button")) {
  b.addEventListener("click", () => {
    document.querySelectorAll("#first button").forEach((o) => o.setAttribute("aria-pressed", o === b));
    $("verdict").textContent = b.dataset.say;
  });
}

// ---- cheating ----
for (const [name, words] of D.refusals) {
  const b = el("button", name);
  b.type = "button";
  b.setAttribute("aria-pressed", "false");
  b.addEventListener("click", () => {
    document.querySelectorAll("#tries button").forEach((o) => o.setAttribute("aria-pressed", o === b));
    $("no").textContent = `No. ${words}`;
  });
  $("tries").append(b);
}

// ---- the alarm tests ----
for (const t of [...D.tests.installed, ...D.tests.operation, ...D.tests.performance]) {
  const row = el("tr"), last = el("td");
  last.append(t.pass ? "Pass" : el("mark", "Fail"));
  row.append(el("td", t.what), el("td", t.should), el("td", t.did), last);
  $("tests").append(row);
}

draw();
open(D.problems[0]);
