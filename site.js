// every drawing on the site. plain javascript, no libraries.
// the numbers come from my notebooks, and each block says which one.

const INK = '#10302a', PAPER = '#f8faf6', GREEN = '#7fb8a4', RULE = '#a9bdb2';
const $ = id => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

// same seed, same drawing on every visit
function seeded(n) {
  return () => {
    n = (n * 1664525 + 1013904223) % 4294967296;
    return n / 4294967296;
  };
}

/* 1. the scan
   an invented chest slice. density() gives a value from 0 (air) to 1 (bone)
   at any point, and each row is drawn thicker where the value is higher.
   no patient data is involved. */

const soft = (edge, x, blur = 0.012) => 1 / (1 + Math.exp((x - edge) / blur));
const blob = (x, y, cx, cy, rx, ry) => Math.hypot((x - cx) / rx, (y - cy) / ry);

// each lung has vessels that start near the heart, fork, and thin out towards the edge
const vessels = (() => {
  const r = seeded(23), out = [];
  const grow = (x, y, z, angle, size, length, forks) => {
    const x2 = x + Math.cos(angle) * length, y2 = y + Math.sin(angle) * length * 1.15, z2 = z + (r() - 0.5) * 0.3;
    out.push({ x, y, x2, y2, z: (z + z2) / 2, size });
    if (forks) for (const turn of [-1, 1])
      grow(x2, y2, z2, angle + turn * (0.25 + r() * 0.4), size * 0.7, length * (0.7 + r() * 0.2), forks - 1);
  };
  for (const side of [-1, 1]) for (let i = 0; i < 16; i++)
    grow(side * 0.24, -0.02 + (r() - 0.5) * 0.12, i / 15, (side < 0 ? Math.PI : 0) + (r() - 0.5) * 2.6, 0.021, 0.12, 3);
  return out;
})();

// how far a point is from a vessel
function away(x, y, v) {
  const dx = v.x2 - v.x, dy = v.y2 - v.y;
  const t = Math.max(0, Math.min(1, ((x - v.x) * dx + (y - v.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - v.x - t * dx, y - v.y - t * dy);
}

function density(x, y, z, near) {
  const edge = Math.hypot(x / 0.98, y / 0.7);
  if (edge > 1.02) return 0;
  let d = 0.32 * soft(1, edge);                       // skin and fat
  d += 0.34 * soft(0.9, edge);                        // muscle

  // ribs sit in the chest wall and slide round as you move down
  const angle = Math.atan2(y / 0.7, x / 0.98);
  const rib = soft(-0.35, -Math.cos(angle * 9 + z * 9), 0.12) * soft(0.045, Math.abs(edge - 0.81), 0.008);
  d = Math.max(d, rib);

  // lungs grow from the top of the chest, then shrink near the base
  const grow = 0.55 + 0.45 * Math.sin(Math.PI * (0.12 + 0.7 * z));
  const heart = 1 / (1 + Math.exp((0.5 - z) / 0.08));
  const left = blob(x, y, -0.44, -0.02, 0.32 * grow, 0.47 * grow);
  const right = blob(x, y, 0.45, 0.0, 0.31 * grow, 0.47 * grow);
  const lung = Math.max(soft(1, left, 0.03), soft(1, right, 0.03));
  d = d * (1 - lung) + 0.07 * lung;
  if (lung > 0.5) for (const v of near) {
    const s = v.size * v.fade;
    d = Math.max(d, 0.85 * soft(1, away(x, y, v) / s, 0.2));
  }

  // heart, aorta, windpipe, spine, breastbone
  const h = blob(x, y, 0.13, -0.14, 0.1 + 0.2 * heart, 0.15 + 0.15 * heart);
  d = Math.max(d, 0.74 * soft(1, h, 0.04));
  d = Math.max(d, 0.9 * soft(1, blob(x, y, 0.11, 0.24, 0.065, 0.065), 0.08));
  if (z < 0.5) d *= 1 - 0.95 * soft(1, blob(x, y, -0.01, 0.0, 0.05, 0.055), 0.08);
  d = Math.max(d, soft(1, blob(x, y, 0, 0.41, 0.14, 0.11), 0.05));
  if (blob(x, y, 0, 0.545, 0.05, 0.04) < 1) d = 0.35;
  d = Math.max(d, soft(1, blob(x, y, 0, -0.59, 0.1, 0.035), 0.08));
  return d;
}

function scan() {
  const canvas = $('scan');
  if (!canvas) return;
  const ctx = canvas.getContext('2d'), slider = $('slice'), button = $('take'), read = $('read');
  const rows = 78, cols = 300;
  let field = [], amount = 1, target = 1;

  function sample() {
    const z = slider.value / 100;
    const near = vessels
      .map(v => ({ ...v, fade: 1 - Math.abs(v.z - z) / 0.11 }))
      .filter(v => v.fade > 0.2);
    field = [];
    for (let j = 0; j < rows; j++) {
      const y = ((j + 0.5) / rows * 2 - 1) * 0.76, row = new Float32Array(cols + 1);
      for (let i = 0; i <= cols; i++) row[i] = density(i / cols * 2 - 1, y, z, near);
      field.push(row);
    }
  }

  function draw() {
    const box = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(box.width * dpr), h = Math.round(box.height * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = INK;
    const gap = h / rows, thin = 0.32 * dpr;
    field.forEach((row, j) => {
      const y = (j + 0.5) * gap, half = v => thin + v * amount * gap * 0.47;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let i = 0; i <= cols; i++) ctx.lineTo(i / cols * w, y - half(row[i]));
      for (let i = cols; i >= 0; i--) ctx.lineTo(i / cols * w, y + half(row[i]));
      ctx.fill();
    });
  }

  function settle() {
    amount += (target - amount) * 0.16;
    if (still || Math.abs(target - amount) < 0.004) amount = target;
    draw();
    if (amount !== target) requestAnimationFrame(settle);
  }

  // ResNet-34, mean test BLEU-4 over 3 seeds (chest-ct-report-generation)
  button.addEventListener('click', () => {
    target = target ? 0 : 1;
    button.textContent = target ? 'Take the scan away' : 'Put the scan back';
    read.innerHTML = target
      ? 'With the scan, the report scores <b>0.1245</b>.'
      : 'With no scan at all, it still scores <b class="y">0.1147</b>.';
    settle();
  });
  slider.addEventListener('input', () => { sample(); draw(); });
  new ResizeObserver(draw).observe(canvas);
  sample();
  draw();
}

/* 2. the roche drawing
   documents on the left, an answer in the middle with each line tied to its
   source, and a signature on the right. it shows the kind of work only. */

function thread() {
  const svg = $('thread');
  if (!svg) return;
  const r = seeded(7), W = 1200, H = 430;
  let back = '', front = '', ties = '';

  const sheet = (x, y, w, h, tilt, lines, fill) => {
    let s = `<g transform="translate(${x} ${y}) rotate(${tilt})"><path d="M0 0h${w}v${h}H0z" fill="${fill}" stroke="${PAPER}" stroke-width="2"/>`;
    for (let i = 0; i < lines; i++)
      s += `<path d="M20 ${30 + i * 17}h${Math.round((w - 40) * (0.55 + 0.45 * r()))}" stroke="${PAPER}" stroke-width="1.6" opacity=".55"/>`;
    return s + '</g>';
  };
  back += sheet(16, 74, 176, 262, -7, 13, INK) + sheet(92, 58, 176, 262, -2, 13, INK) + sheet(178, 66, 176, 262, 4, 13, INK);

  // four lines of the answer, each one tied back to a line in a document
  const from = [[182, 122], [228, 180], [252, 232], [196, 292]];
  from.forEach(([x, y], i) => {
    const ty = 118 + i * 62;
    back += `<path d="M${x} ${y}h84" stroke="${GREEN}" stroke-width="6"/>`;
    ties += `<path d="M${x + 84} ${y}C${x + 190} ${y} ${380} ${ty} ${470} ${ty}" fill="none" stroke="${GREEN}" stroke-width="2.5"/>`;
    front += `<path d="M470 ${ty - 9}h18v18h-18z" fill="${GREEN}"/>`
      + `<path d="M506 ${ty - 6}h${[196, 172, 204, 150][i]}M506 ${ty + 8}h${[120, 150, 92, 128][i]}" stroke="${INK}" stroke-width="3"/>`;
  });
  const slip = `<path d="M446 62h296v300H446z" fill="${PAPER}"/>`;

  // the person signs
  const sign = `<path d="M742 212h128" stroke="${PAPER}" stroke-width="2.5"/>`
    + `<path d="M870 92h306v240H870z" fill="none" stroke="${PAPER}" stroke-width="2.5"/>`
    + `<path d="M902 132h170M902 156h232M902 180h140" stroke="${PAPER}" stroke-width="1.6" opacity=".55"/>`
    + `<path d="M902 292h242" stroke="${PAPER}" stroke-width="1.6"/>`
    + `<path d="M916 280c14-40 34-62 40-50s-22 52-10 52 24-40 34-40-6 34 6 34 16-28 26-28-2 26 10 24 14-60 26-62-14 60 0 62 20-24 32-24 4 18 18 16 18-14 34-20" fill="none" stroke="${PAPER}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
  svg.setAttribute('viewBox', `0 0 ${W} ${H - 26}`);
  svg.innerHTML = back + ties + slip + front + sign;
}

/* 3. dots with whiskers. value, optional standard deviation, yellow if it fell short */

function dots(id, max, ticks, rows) {
  const el = $(id);
  if (!el) return;
  const pc = v => (v / max * 100).toFixed(2) + '%';
  el.innerHTML = rows.map(row => {
    if (row.group) return `<p class="grp">${row.group}</p>`;
    const sd = row.sd ? `<i style="left:${pc(row.v - row.sd)};width:${pc(row.sd * 2)}"></i>` : '';
    return `<div class="r${row.short ? ' short' : ''}"><span>${row.name}</span><div class="t">${sd}<b style="left:${pc(row.v)}"></b></div><span>${row.v.toFixed(row.dp || 4)}</span></div>`;
  }).join('') + `<div class="r ax"><span></span><div class="t">${ticks.map(t => `<em style="left:${pc(t)}">${t}</em>`).join('')}</div><span></span></div>`;
}

// chest-ct-report-generation, mean and standard deviation over 3 seeds
dots('bleu', 0.16, [0, 0.05, 0.1, 0.15], [
  { group: 'ResNet-34' }, { name: 'Real scan', v: 0.1245, sd: 0.0210 }, { name: 'Blank input', v: 0.1147, sd: 0.0283, short: 1 },
  { group: 'VGG-16' }, { name: 'Real scan', v: 0.1211, sd: 0.0128 }, { name: 'Blank input', v: 0.0909, sd: 0.0055, short: 1 },
  { group: 'Med3D' }, { name: 'Real scan', v: 0.0936, sd: 0.0109 }, { name: 'Blank input', v: 0.1047, sd: 0.0319, short: 1 }
]);

// customer-behaviour-ml, test set R squared
dots('spend', 1, [0, 0.5, 1], [
  { name: 'Linear regression', v: 0.886, dp: 3 }, { name: 'Neural network', v: 0.885, dp: 3, short: 1 }, { name: 'Random forest', v: 0.867, dp: 3, short: 1 }
]);

/* 4. glioma tablets. one tablet is one patient in the test set.
   73 with glioblastoma, 100 with lower-grade glioma. counts for each
   threshold come from the threshold table in tcga-glioma-grading. */

function tablets() {
  const slider = $('threshold');
  if (!slider) return;
  const table = {   // threshold: [glioblastomas caught, false alarms]
    3: [66, 21], 4: [65, 18], 5: [64, 17], 6: [64, 15], 7: [56, 14]
  };
  const fill = (id, total, off) => {
    $(id).innerHTML = Array.from({ length: total }, (_, i) => `<i${i >= total - off ? ' class="off"' : ''}></i>`).join('');
  };
  const show = () => {
    const [caught, alarms] = table[slider.value];
    fill('gbm', 73, 73 - caught);
    fill('lgg', 100, alarms);
    $('gbmText').innerHTML = `<b>${caught}</b> of 73 glioblastomas caught, <b class="y">${73 - caught} missed</b>`;
    $('lggText').innerHTML = `<b>${100 - alarms}</b> of 100 lower-grade patients cleared, <b class="y">${alarms} false alarms</b>`;
    $('thrNow').textContent = '0.' + slider.value;
    slider.setAttribute('aria-valuetext', `Threshold 0.${slider.value}`);
  };
  slider.addEventListener('input', show);
  show();
}

/* 5. smaller studies */

// vehicle-damage-cnn. bar length is the number of test images, yellow is the share missed
if ($('cars')) $('cars').innerHTML = [
  ['Scratch', 470, 0.43], ['Dent', 416, 0.42], ['Glass shatter', 237, 0.94],
  ['Lamp broken', 176, 0.76], ['Tyre flat', 107, 0.89], ['Crack', 34, 0.71]
].map(([name, n, recall]) =>
  `<div><span>${name}</span><u><i style="width:${n / 4.7 * recall}%"></i><i style="width:${n / 4.7 * (1 - recall)}%"></i></u></div>`).join('');

// medical-image-processing. white matter noise, standard deviation after each filter
if ($('noise')) $('noise').innerHTML = [
  ['Original', 5.30], ['Gaussian, 21% less', 5.30 * 0.79], ['Median, 32% less', 5.30 * 0.68], ['Bilateral, 41% less', 3.10]
].map(([name, sd]) => {
  const r = seeded(19);   // same noise each time, only the size of it changes
  let d = 'M0 27';
  for (let x = 3; x <= 480; x += 3) {
    const n = (r() + r() + r() + r() - 2) * 1.73;
    d += `L${x} ${(27 - n * sd * 2.1).toFixed(1)}`;
  }
  return `<div><svg viewBox="0 0 480 54" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" fill="none" stroke="${INK}" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg><span>${name}</span></div>`;
}).join('');

// a dinner table. one place and one name card per guest
if ($('post')) {
  const r = seeded(8);
  let s = `<path d="M0 4h620v112H0z" fill="none"/><path d="M0 118h620" stroke="${INK}" stroke-width="2.5"/>`;
  for (let i = 0; i < 6; i++) {
    const x = 54 + i * 102;
    let name = `M${x - 27} 138`, left = x - 27;
    while (left < x + 8 + r() * 16) {   // a scribble, different for each guest
      const w = 5 + r() * 7, up = r() > 0.7 ? 24 : 9 + r() * 6;
      name += `q${w * 0.3} ${-up} ${w * 0.55} ${-up * 0.35}t${w * 0.45} ${up * 0.35}`;
      left += w;
    }
    s += `<circle cx="${x}" cy="58" r="40" fill="${PAPER}" stroke="${INK}" stroke-width="2"/><circle cx="${x}" cy="58" r="27" fill="none" stroke="${INK}" stroke-width="1.4"/>`
      + `<path d="M${x - 38} 104h76l5 50h-86z" fill="${PAPER}" stroke="${INK}" stroke-width="2"/><path d="${name}" fill="none" stroke="${INK}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  $('post').innerHTML = s;
}

// life hq. one day, left to right. the agent runs at the start of it, i read what it wrote later
if ($('day')) {
  let s = '';
  for (let i = 0; i <= 48; i++) {
    const a = Math.PI * (1 - i / 48), x = 300 + Math.cos(a) * 268, y = 236 - Math.sin(a) * 196;
    const x2 = 300 + Math.cos(a) * 246, y2 = 236 - Math.sin(a) * 178;
    s += `<path d="M${x.toFixed(1)} ${y.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${INK}" stroke-width="${i > 5 && i < 9 ? 7 : 1.6}"/>`;
  }
  // the database is drawn as a pharmacy drawer unit, with one drawer open
  s += `<path d="M94 124C130 150 160 168 196 176" fill="none" stroke="${INK}" stroke-width="2.5"/>`
    + `<path d="M196 118h112v118H196z" fill="${PAPER}" stroke="${INK}" stroke-width="2.5"/>`;
  for (let row = 0; row < 4; row++) for (let col = 0; col < 3; col++) {
    const x = 202 + col * 34, y = 125 + row * 27, open = row === 2 && col === 0;
    s += `<path d="M${x} ${y}h32v23h-32z" fill="${open ? INK : 'none'}" stroke="${INK}" stroke-width="1.6"/><path d="M${x + 11} ${y + 11}h10" stroke="${open ? PAPER : INK}" stroke-width="3"/>`;
  }
  s += `<path d="M308 190h56" stroke="${INK}" stroke-width="2.5"/><path d="M364 122h112v114H364z" fill="${PAPER}" stroke="${INK}" stroke-width="2.5"/>`
    + `<path d="M380 144h52M380 162h80M380 176h80M380 190h58M380 210h34" stroke="${INK}" stroke-width="3"/>`
    + `<path d="M0 237h600" stroke="${INK}" stroke-width="2.5"/>`;
  $('day').innerHTML = s;
}

/* 6. career line. start and end in years */

if ($('years')) {
  const from = 2017, to = 2027.2, pc = v => ((v - from) / (to - from) * 100).toFixed(2) + '%';
  $('yr').innerHTML = Array.from({ length: 11 }, (_, i) => `<span style="left:${pc(from + i)}">${from + i}</span>`).join('');
  document.querySelectorAll('.job').forEach(j => {
    const [a, b] = j.dataset.span.split(' ').map(Number);
    j.querySelector('.line').innerHTML = `<i style="left:${pc(a)};width:${((b - a) / (to - from) * 100).toFixed(2)}%"></i>`;
  });
}

/* 7. the write-up page */

// finding F1 over 14 categories, test set
dots('f1', 0.4, [0, 0.1, 0.2, 0.3, 0.4], [
  { name: 'Med3D, blank input', v: 0.3671, short: 1 }, { name: 'Fixed list of 5 findings', v: 0.3640, short: 1 },
  { name: 'VGG-16, real scan', v: 0.2719 }, { name: 'ResNet-34, real scan', v: 0.2114 },
  { name: 'Med3D, real scan', v: 0.1458 }, { name: 'Predict nothing', v: 0.1002 }
]);

// 100 small reports. same line lengths means the same report
function pile(id, unique, seed) {
  const el = $(id);
  if (!el) return;
  const r = seeded(seed), lines = () => [0, 1, 2, 3].map(() => 9 + r() * 19), same = lines();
  let s = '';
  for (let i = 0; i < 100; i++) {
    const own = i < unique, x = (i % 10) * 40, y = Math.floor(i / 10) * 34, shape = own ? lines() : same;
    s += `<g transform="translate(${x} ${y})">${own ? '' : `<path d="M-3 -3h36v28H-3z" fill="#ffcc00"/>`}<path d="${shape.map((w, k) => `M0 ${2 + k * 6}h${w.toFixed(1)}`).join('')}" stroke="${INK}" stroke-width="2.6"/></g>`;
  }
  el.setAttribute('viewBox', '-4 -4 402 340');
  el.innerHTML = s;
}
pile('written', 99, 5);
pile('generated', 3, 11);

/* 8. trial data checks (trial-data-checks repository)
   one patient's weight in lb, as published. the second value is the odd one. */

if ($('weights')) {
  const visits = ['Screening', 'Baseline', '2', '4', '6', '8', '12', '16', '20', '24', '26'];
  const lb = [172, 98, 174, 173, 175, 171, 170, 171, 171, 171.5, 179.5], odd = 1;
  const others = lb.filter((_, i) => i !== odd).sort((a, b) => a - b);
  const usual = (others[4] + others[5]) / 2, nearby = [lb[0], lb[2], lb[3]];
  const svg = $('weights'), typed = $('typed'), ask = $('ask');

  const draw = () => {
    const w = svg.clientWidth, h = Math.max(250, Math.min(360, w * 0.62)), v = +typed.value;
    const x = i => 34 + i * (w - 56) / (lb.length - 1), y = n => 16 + (270 - n) / 200 * (h - 64);
    // the same two limits the code settled on
    const jump = Math.min(...nearby.map(n => Math.abs(v - n) / n)) > 0.06, unlike = Math.abs(v - usual) / usual > 0.27;
    let s = '';
    for (const n of [100, 150, 200, 250]) s += `<path d="M34 ${y(n)}H${w}" stroke="${RULE}"/><text x="0" y="${y(n) + 5}">${n}</text>`;
    s += `<path d="${lb.map((n, i) => `${i ? 'L' : 'M'}${x(i)} ${y(i === odd ? v : n)}`).join('')}" fill="none" stroke="${INK}" stroke-width="2.5"/>`;
    lb.forEach((n, i) => { if (i !== odd) s += `<circle cx="${x(i)}" cy="${y(n)}" r="6" fill="${INK}"/>`; });
    s += `<circle cx="${x(odd)}" cy="${y(v)}" r="10" fill="${jump || unlike ? PAPER : INK}" stroke="${INK}" stroke-width="4"/>`;
    s += `<text x="${x(odd) + 18}" y="${y(v) + 6}" class="big">${v} lb</text>`;
    visits.forEach((name, i) => { if (i > 1 && (w > 420 || i % 2 === 0)) s += `<text x="${x(i)}" y="${h - 22}" text-anchor="middle">${name}</text>`; });
    s += `<text x="${x(2)}" y="${h - 3}">week of the trial</text>`;
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.style.height = h + 'px';
    svg.innerHTML = s;
    ask.innerHTML = jump || unlike
      ? `At <b>${v} lb</b> I ask the hospital to check the original reading.`
      : v === 172 ? `At <b>172 lb</b> it matches the visits around it, so I ask nothing.`
      : `At <b>${v} lb</b> I ask nothing. <span class="y">If it is a slip, it gets through.</span>`;
  };
  typed.addEventListener('input', draw);
  new ResizeObserver(draw).observe(svg);
  draw();
}

// out of 100 each, final hospitals, rounds 200 to 209
const found = [
  ['Blood pressure numbers swapped', 100], ['Temperature missing its decimal point', 100], ['Reading left blank', 100],
  ['End date missing', 100], ['Side effect ends in the wrong year', 100], ['Reading entered twice', 100],
  ['Weight in the wrong unit', 98], ['Visit in the wrong year', 89], ['Weight digits swapped', 89],
  ['Wrong dose', 87], ['Weight from another patient', 82], ['Blood pressure digits swapped', 54], ['Blood pressure last digit wrong', 0]
];
if ($('found')) $('found').innerHTML = found.map(([name, n]) =>
  `<div><span>${name}</span><u><i style="width:${n}%"></i>${n < 100 ? `<i style="width:${100 - n}%"></i>` : ''}</u><b>${n}</b></div>`).join('');

// the same score for the home page, next to what standard checks catch
if ($('checked')) $('checked').innerHTML = [['My checks', 1099], ['Standard checks', 697]].map(([name, n]) =>
  `<div><span>${name}</span><u><i style="width:${n / 13}%"></i><i style="width:${100 - n / 13}%"></i></u><b>${n.toLocaleString('en-GB')}</b></div>`).join('');

scan();
thread();
tablets();
