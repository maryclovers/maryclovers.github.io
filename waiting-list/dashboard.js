// draws the dashboard from data/page.js, which prepare.py writes
const last = DATA.months.length - 1;
const n = x => x.toLocaleString("en-GB");
const signed = x => (x > 0 ? "+" : x < 0 ? "\u2212" : "") + n(Math.abs(x));
const monthName = m => new Date(m + "-15").toLocaleDateString("en-GB", { month: "long", year: "numeric" });
const shortMonth = m => new Date(m + "-15").toLocaleDateString("en-GB", { month: "short" });
const inTime = d => d.waiting.map((w, i) => w ? 100 * (1 - d.over_18_weeks[i] / w) : 0);

// the nhs file puts smaller services together under names like "Other - Medicals"
const TIDY = { X02: "Other medical", X03: "Other mental health", X04: "Other children's", X05: "Other surgical", X06: "Everything else",
  C_150: "Neurosurgery", C_110: "Trauma and orthopaedics", C_120: "Ear, nose and throat" };
const hull = DATA.departments.C_999;
const departments = Object.entries(DATA.departments).filter(([code]) => code !== "C_999")
  .map(([code, d]) => ({ code, ...d, name: TIDY[code] || d.name }));

let chosen = null;      // null means the whole trust
let order = "most";

function words() {
  const now = inTime(hull)[last], then = inTime(hull)[0], eng = inTime(DATA.england);
  document.getElementById("answer").textContent =
    `In ${monthName(DATA.months[last])} there were ${n(hull.waiting[last])} waits on the list at Hull's hospitals, and ` +
    `${n(hull.over_18_weeks[last])} of them had gone past 18 weeks. It is not getting better. A year ago ${then.toFixed(1)}% were still inside ` +
    `18 weeks and now it is ${now.toFixed(1)}%, while England went from ${eng[0].toFixed(1)}% to ${eng[last].toFixed(1)}%.`;
  const facts = [
    [n(hull.over_18_weeks[last]), `past 18 weeks, ${signed(hull.over_18_weeks[last] - hull.over_18_weeks[0])} in a year`],
    [n(hull.over_52_weeks[last]), `past a whole year, ${signed(hull.over_52_weeks[last] - hull.over_52_weeks[0])} in a year`],
    [`${now.toFixed(1)}%`, `inside 18 weeks. The NHS promise is 92%`],
  ];
  document.getElementById("facts").innerHTML = facts.map(([a, b]) => `<div><b>${a}</b>${b}</div>`).join("");
}

function list() {
  const change = d => d.over_18_weeks[last] - d.over_18_weeks[0];
  const sorts = { most: (a, b) => b.over_18_weeks[last] - a.over_18_weeks[last], worse: (a, b) => change(b) - change(a), better: (a, b) => change(a) - change(b) };
  const keep = { most: () => true, worse: d => change(d) > 0, better: d => change(d) < 0 };
  const shown = departments.filter(keep[order]).sort(sorts[order]);
  const biggest = Math.max(...departments.flatMap(d => [d.over_18_weeks[0], d.over_18_weeks[last]]));
  document.getElementById("rows").innerHTML = shown.map(d => `
    <li><button data-code="${d.code}" aria-pressed="${d.code === chosen}">
      <span>${d.name}</span>
      <span class="n">${n(d.over_18_weeks[last])} <i>${change(d) ? signed(change(d)) : "same"}</i></span>
      <span class="bar" aria-hidden="true"><span style="width:${100 * d.over_18_weeks[last] / biggest}%"></span><em style="left:${100 * d.over_18_weeks[0] / biggest}%"></em></span>
    </button></li>`).join("");
}

function chart() {
  const d = chosen ? departments.find(x => x.code === chosen) : hull;
  const mine = inTime(d), eng = inTime(DATA.england);
  const name = chosen ? d.name : "All of Hull's hospitals";
  document.getElementById("chartname").textContent = name;
  document.getElementById("chartsay").textContent =
    `${mine[last].toFixed(1)}% of waits are inside 18 weeks. A year ago it was ${mine[0].toFixed(1)}%. ` +
    `${n(d.over_52_weeks[last])} have waited more than a year.`;

  // the bottom of the scale moves to fit the department, so the axis always says where it starts
  const W = 480, H = 300, L = 44, R = 78, T = 18, B = 34;
  const low = Math.floor((Math.min(...mine, ...eng) - 3) / 10) * 10, high = Math.min(100, Math.ceil((Math.max(...mine, ...eng) + 3) / 10) * 10);
  const x = i => L + i * (W - L - R) / last, y = v => T + (high - v) * (H - T - B) / (high - low);
  const line = a => a.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${name}, share of waits inside 18 weeks, ${mine[0].toFixed(1)}% to ${mine[last].toFixed(1)}%. England ${eng[0].toFixed(1)}% to ${eng[last].toFixed(1)}%.">`;
  for (let v = low; v <= high; v += 10) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${y(v) + 5}" text-anchor="end">${v}%</text>`;
  DATA.months.forEach((m, i) => { if (i % 3 === 0) s += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${shortMonth(m)}</text>`; });
  s += `<path d="${line(eng)}" fill="none" stroke="var(--mid)" stroke-width="2.5" stroke-dasharray="6 5"/><path d="${line(mine)}" fill="none" stroke="var(--ink)" stroke-width="3.5"/>`;
  s += `<circle cx="${x(last)}" cy="${y(mine[last])}" r="5" fill="var(--ink)"/>`;
  // keep the two names apart when the lines finish close together
  let a = y(mine[last]), b = y(eng[last]);
  if (Math.abs(a - b) < 20) { const m = (a + b) / 2, up = a < b ? -1 : 1; a = m + up * 10; b = m - up * 10; }
  s += `<text x="${x(last) + 11}" y="${a + 5}" font-weight="700">${chosen ? "Here" : "Hull"}</text><text x="${x(last) + 11}" y="${b + 5}">England</text>`;
  s += `<line id="cross" y1="${T}" y2="${H - B}" stroke="var(--ink)" visibility="hidden"/><rect x="${L - 10}" y="${T}" width="${W - L - R + 20}" height="${H - T - B}" fill="transparent" id="touch"/></svg>`;
  document.getElementById("chart").innerHTML = s;

  const tip = document.getElementById("tip"), touch = document.getElementById("touch"), cross = document.getElementById("cross");
  tip.textContent = "Slide along the chart to read a month.";
  touch.style.touchAction = "pan-y";
  touch.onpointermove = touch.onpointerdown = e => {
    const box = touch.ownerSVGElement.getBoundingClientRect();
    const i = Math.max(0, Math.min(last, Math.round(((e.clientX - box.left) * W / box.width - L) / ((W - L - R) / last))));
    cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", "visible");
    tip.textContent = `${monthName(DATA.months[i])}, ${chosen ? "here" : "Hull"} ${mine[i].toFixed(1)}%, England ${eng[i].toFixed(1)}%`;
  };
}

function table() {
  const rows = [...departments].sort((a, b) => a.name.localeCompare(b.name)).concat({ ...hull, name: "Everybody" });
  document.getElementById("table").innerHTML =
    `<thead><tr><th>Department</th><th>Waits</th><th>Past 18 weeks</th><th>A year ago</th><th>Past a year</th><th>Inside 18 weeks</th></tr></thead><tbody>` +
    rows.map(d => `<tr><td>${d.name}</td><td>${n(d.waiting[last])}</td><td>${n(d.over_18_weeks[last])}</td><td>${n(d.over_18_weeks[0])}</td><td>${n(d.over_52_weeks[last])}</td><td>${inTime(d)[last].toFixed(1)}%</td></tr>`).join("") + "</tbody>";
}

document.getElementById("rows").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  chosen = chosen === b.dataset.code ? null : b.dataset.code;
  list(); chart();
  document.querySelector(`[data-code="${b.dataset.code}"]`)?.focus({ preventScroll: true });
  // on a phone the chart sits above the list, so go back up to it
  if (matchMedia("(max-width: 61.9rem)").matches) document.getElementById("chartname").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
});
document.querySelectorAll("[data-order]").forEach(b => b.onclick = () => {
  order = b.dataset.order;
  document.querySelectorAll("[data-order]").forEach(x => x.setAttribute("aria-pressed", x === b));
  list();
});
words(); list(); chart(); table();
