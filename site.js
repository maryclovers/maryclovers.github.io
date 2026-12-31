// every drawing on the site. plain javascript, no libraries.
// the numbers come from my notebooks, and each block says which one.

const INK = '#1d1d1f', PAPER = '#ffffff', BLUE = '#0071e3', RULE = '#d2d2d7', PENCIL = '#c7c7cc';
const $ = id => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

// the filled part of a slider stops where the knob is
const paint = el => el.style.setProperty('--at', (el.value - el.min) / (el.max - el.min) * 100 + '%');
document.querySelectorAll('input[type=range]').forEach(el => { paint(el); el.addEventListener('input', () => paint(el)); });

// a spring. it always starts from where the thing is now, so you can interrupt it.
// response is roughly how many seconds it takes. bounce 1 means none, lower means more.
function spring(x) {
  return {
    x, v: 0, to: x, response: 0.4, bounce: 1,
    step(dt) {
      const w = 2 * Math.PI / this.response;
      for (let left = Math.min(dt, 0.05); left > 0; left -= 0.004) {   // small steps keep it steady
        const t = Math.min(left, 0.004);
        this.v += (w * w * (this.to - this.x) - 2 * this.bounce * w * this.v) * t;
        this.x += this.v * t;
      }
    },
    land() { this.x = this.to; this.v = 0; }
  };
}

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
  const rows = 78;
  let cols = 300;
  const depth = spring(+slider.value);   // 0 is the top of the chest, 100 is the base
  const amount = spring(1);              // 1 is the scan, 0 is blank
  let field = [], held = null, last = 0, running = false;

  // half the detail while it moves, all of it once it stops. you cannot see the difference mid-drag
  function sample(detail = 300) {
    cols = detail;
    const z = depth.x / 100;
    const near = vessels
      .map(v => ({ ...v, fade: 1 - Math.abs(v.z - z) / 0.11 }))
      .filter(v => v.fade > 0.2);
    field = [];
    for (let j = 0; j < rows; j++) {
      const y = ((j + 0.5) / rows * 2 - 1) * 0.76, row = new Float32Array(cols + 1);
      // only the vessels that cross this row, so it keeps up with a finger
      const here = near.filter(v => y > Math.min(v.y, v.y2) - v.size * 2 && y < Math.max(v.y, v.y2) + v.size * 2);
      for (let i = 0; i <= cols; i++) row[i] = density(i / cols * 2 - 1, y, z, here);
      field.push(row);
    }
  }

  function draw() {
    const box = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(box.width * dpr), h = Math.round(box.height * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.clearRect(0, 0, w, h);
    // white on black, like a real ct. the lines fade out at the sides
    const light = ctx.createLinearGradient(0, 0, w, 0);
    [[0, 0], [0.08, 1], [0.92, 1], [1, 0]].forEach(([at, a]) => light.addColorStop(at, `rgb(245 245 247 / ${a})`));
    ctx.fillStyle = light;
    const gap = h / rows, thin = 0.32 * dpr;
    field.forEach((row, j) => {
      const y = (j + 0.5) * gap, half = v => thin + v * amount.x * gap * 0.47;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let i = 0; i <= cols; i++) ctx.lineTo(i / cols * w, y - half(row[i]));
      for (let i = cols; i >= 0; i--) ctx.lineTo(i / cols * w, y + half(row[i]));
      ctx.fill();
    });
  }

  // one loop for both springs. it stops when nothing is moving.
  function tick(now) {
    const dt = (now - last) / 1000, was = depth.x;
    last = now;
    if (!held) {
      depth.step(dt);
      if (Math.abs(depth.to - depth.x) < 0.05 && Math.abs(depth.v) < 0.5) depth.land();
    }
    amount.step(dt);
    if (Math.abs(amount.to - amount.x) < 0.003 && Math.abs(amount.v) < 0.02) amount.land();
    running = !!held || depth.x !== depth.to || amount.x !== amount.to;
    if (depth.x !== was || held || cols < 300) { sample(running ? 150 : 300); slider.value = depth.x; paint(slider); }
    draw();
    if (running) requestAnimationFrame(tick);
  }
  function go() {
    if (still) { if (!held) depth.land(); amount.land(); }
    if (running) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(tick);
  }

  // drag the scan. side to side moves through the chest, up and down is left for scrolling.
  // past either end it gives a little and gets heavier, so you can feel that it stops there.
  const give = over => over * 55 / (100 + 0.55 * Math.abs(over));
  const soften = x => x < 0 ? give(x) : x > 100 ? 100 + give(x - 100) : x;

  canvas.addEventListener('pointerdown', e => {
    if (e.button || held) return;
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('held');
    held = { id: e.pointerId, from: e.clientX, start: depth.x, trail: [[performance.now(), depth.x]] };
    depth.to = depth.x; depth.v = 0;   // catch it, even while it is still moving
    go();
  });
  canvas.addEventListener('pointermove', e => {
    if (!held || e.pointerId !== held.id) return;
    depth.x = depth.to = soften(held.start + (e.clientX - held.from) / canvas.clientWidth * 100);
    held.trail.push([performance.now(), depth.x]);
    if (held.trail.length > 8) held.trail.shift();
  });
  const drop = e => {
    if (!held || e.pointerId !== held.id) return;
    // speed over the last tenth of a second. holding still before letting go means no throw
    const now = performance.now(), recent = held.trail.filter(([t]) => now - t < 100);
    const [t0, x0] = recent[0] || [now, depth.x];
    depth.v = recent.length > 1 && e.type === 'pointerup' ? (depth.x - x0) / Math.max(0.016, (now - t0) / 1000) : 0;
    const rest = depth.x + depth.v * 0.165;   // where the throw would carry it
    depth.to = Math.max(0, Math.min(100, rest));
    depth.response = 0.5;
    depth.bounce = rest === depth.to ? 1 : 0.8;   // it only bounces off an end
    held = null;
    canvas.classList.remove('held');
    go();
  };
  canvas.addEventListener('pointerup', drop);
  canvas.addEventListener('pointercancel', drop);

  // ResNet-34, mean test BLEU-4 over 3 seeds (chest-ct-report-generation)
  button.addEventListener('click', () => {
    amount.to = amount.to ? 0 : 1;
    button.textContent = amount.to ? 'Take the scan away' : 'Put the scan back';
    read.innerHTML = amount.to
      ? 'With the scan, my model scores <b>0.1245</b>.'
      : 'With no scan at all, <b class="y">0.1147</b>.';
    go();
  });
  slider.addEventListener('input', () => { depth.to = +slider.value; depth.land(); sample(); draw(); });
  new ResizeObserver(draw).observe(canvas);

  // the first time you see it, it slides into place, which shows that it moves
  if (!still) {
    const rest = depth.x;
    depth.x = depth.to = rest - 26;
    new IntersectionObserver(([seen], watch) => {
      if (!seen.isIntersecting) return;
      watch.disconnect();
      if (held || depth.x !== rest - 26) return;   // already being moved, leave it alone
      depth.response = 1.1; depth.bounce = 1; depth.to = rest;
      go();
    }, { threshold: 0.45 }).observe(canvas);
  }
  sample();
  draw();
}

/* 2. the roche drawing
   documents, then an answer with each line tied to its source. tap a line and the rest
   steps back. nothing is signed until you sign it. it shows the kind of work only. */

function thread() {
  const svg = $('thread'), sign = $('sign');
  if (!svg) return;
  let tall = null, picked = -1;

  const page = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${PAPER}" stroke="${RULE}" stroke-width="1.5"/>`;
  const name = (x, y, size) => `<path class="ink" pathLength="1" transform="translate(${x} ${y}) scale(${size})" d="M0 0c14-40 34-62 40-50s-22 52-10 52 24-40 34-40-6 34 6 34 16-28 26-28-2 26 10 24 14-60 26-62-14 60 0 62 20-24 32-24 4 18 18 16 18-14 34-20" fill="none" stroke="${INK}" stroke-width="${4 / size}" stroke-linecap="round" stroke-linejoin="round"/>`;

  function draw() {
    const narrow = svg.clientWidth < 640;
    if (narrow === tall) return;
    tall = narrow;
    const r = seeded(7);
    const sheet = (x, y, w, h, tilt) => {
      let s = `<g transform="translate(${x} ${y}) rotate(${tilt})">${page(0, 0, w, h)}`;
      for (let i = 0; i < 13; i++) s += `<path d="M${w * 0.11} ${h * (0.115 + i * 0.065)}h${Math.round(w * 0.78 * (0.55 + 0.45 * r()))}" stroke="${PENCIL}" stroke-width="3" stroke-linecap="round"/>`;
      return s + '</g>';
    };
    // where each line starts in the documents, and the row it ends on in the answer
    const g = tall
      ? { box: '0 0 400 600', docs: sheet(18, 34, 140, 200, -6) + sheet(126, 20, 140, 200, -1) + sheet(238, 24, 140, 200, 5), card: page(44, 284, 312, 296), from: [[48, 96], [146, 78], [262, 118], [166, 172]], run: 62, x: 74, y: 326, gap: 46, long: [210, 180, 220, 160] }
      : { box: '0 0 1040 404', docs: sheet(16, 74, 176, 262, -7) + sheet(92, 58, 176, 262, -2) + sheet(178, 66, 176, 262, 4), card: page(560, 30, 440, 340), from: [[182, 122], [228, 180], [252, 232], [196, 292]], run: 84, x: 594, y: 84, gap: 52, long: [330, 280, 345, 250] };
    let s = g.docs, card = g.card;
    g.from.forEach(([x, y], i) => {
      const ty = g.y + i * g.gap, end = x + g.run;
      const curve = tall ? `M${x} ${y}C${x - 10} ${y + 170} -30 ${ty - 60} 46 ${ty}` : `M${end} ${y}C${end + 150} ${y} ${g.x - 170} ${ty} ${g.x - 32} ${ty}`;
      s += `<g class="tie" data-i="${i}"><path d="M${x} ${y}h${g.run}" stroke="${BLUE}" stroke-width="7" stroke-linecap="round"/><path class="run" pathLength="1" d="${curve}" fill="none" stroke="${BLUE}" stroke-width="2.5"/></g>`;
      card += `<g class="tie line" data-i="${i}" role="button" tabindex="0" aria-pressed="false" aria-label="Line ${i + 1} of the answer. Show its source."><rect x="${g.x - 24}" y="${ty - g.gap / 2}" width="${tall ? 300 : 420}" height="${g.gap}" fill="transparent"/><circle cx="${g.x}" cy="${ty}" r="8" fill="${BLUE}"/><path d="M${g.x + 28} ${ty - 7}h${g.long[i]}M${g.x + 28} ${ty + 8}h${g.long[(i + 2) % 4] * 0.6}" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/></g>`;
    });
    const low = tall ? 556 : 338;
    svg.setAttribute('viewBox', g.box);
    svg.innerHTML = s + card + `<path d="M${g.x} ${low}h${tall ? 252 : 372}" stroke="${PENCIL}" stroke-width="1.6"/>` + name(tall ? 90 : 640, low - 10, tall ? 0.72 : 0.82);
    pick(picked);
  }

  const pick = i => {
    picked = i;
    svg.classList.toggle('one', i >= 0);
    svg.querySelectorAll('.tie').forEach(t => {
      t.classList.toggle('on', +t.dataset.i === i);
      if (t.matches('.line')) t.setAttribute('aria-pressed', +t.dataset.i === i);
    });
  };
  const tap = e => { const line = e.target.closest('.line'), i = line ? +line.dataset.i : -1; pick(i === picked ? -1 : i); };
  svg.addEventListener('click', tap);
  svg.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(e); } });
  sign.addEventListener('click', () => {
    const signed = svg.classList.toggle('signed');
    sign.textContent = signed ? 'Take it back' : 'Sign it off';
  });
  new ResizeObserver(draw).observe(svg);
  draw();
  // the threads run across the first time you see it
  new IntersectionObserver(([seen], watch) => { if (seen.isIntersecting) { svg.classList.add('seen'); watch.disconnect(); } }, { threshold: 0.35 }).observe(svg);
}

/* pill switches. slide the white part to the one you pressed, then say which */
function choose(id, then) {
  const seg = $(id);
  if (!seg) return;
  const all = [...seg.children];
  seg.addEventListener('click', e => {
    const i = all.indexOf(e.target.closest('button'));
    if (i < 0) return;
    seg.style.setProperty('--i', i);
    all.forEach((b, k) => b.setAttribute('aria-pressed', k === i));
    then(i);
  });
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

/* 4. glioma tablets. one tablet is one patient in the test set.
   73 with glioblastoma, 100 with lower-grade glioma. counts for each
   threshold come from the threshold table in tcga-glioma-grading. */

function tablets() {
  const slider = $('threshold');
  if (!slider) return;
  const table = {   // threshold: [glioblastomas caught, false alarms]
    3: [66, 21], 4: [65, 18], 5: [64, 17], 6: [64, 15], 7: [56, 14]
  };
  // the tablets are made once, so each one can turn when its patient changes side
  const fill = (id, total, off) => {
    const tray = $(id);
    if (!tray.children.length) tray.innerHTML = '<i></i>'.repeat(total);
    [...tray.children].forEach((tablet, i) => tablet.classList.toggle('off', i >= total - off));
  };
  const show = () => {
    const [caught, alarms] = table[slider.value];
    fill('gbm', 73, 73 - caught);
    fill('lgg', 100, alarms);
    $('gbmText').innerHTML = `<b class="y">${73 - caught} of 73</b> aggressive tumours missed`;
    $('lggText').innerHTML = `<b class="y">${alarms} of 100</b> false alarms`;
    $('thrNow').textContent = '0.' + slider.value;
    slider.setAttribute('aria-valuetext', `Threshold 0.${slider.value}`);
  };
  slider.addEventListener('input', show);
  show();
}

/* 5. small things to play with */

// medical-image-processing. white matter noise, standard deviation after each filter
if ($('noise')) {
  const filters = [[5.30, 'A brain MRI, before.'], [5.30 * 0.79, '21% less noise.'], [5.30 * 0.68, '32% less noise.'], [3.10, '41% less noise.<br><span class="y">It changed the scan the most.</span>']];
  const size = spring(filters[0][0]), r = seeded(19), wiggle = [];
  for (let x = 0; x <= 480; x += 3) wiggle.push((r() + r() + r() + r() - 2) * 1.73);   // same noise, only the size changes
  $('noise').innerHTML = `<path fill="none" stroke="${INK}" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
  const line = $('noise').firstChild;
  const draw = () => line.setAttribute('d', 'M' + wiggle.map((n, i) => `${i * 3} ${(75 - n * size.x * 6).toFixed(1)}`).join('L'));
  let last = 0, running = false;
  const tick = now => {
    size.step((now - last) / 1000); last = now;
    running = Math.abs(size.to - size.x) > 0.01 || Math.abs(size.v) > 0.05;
    if (!running) size.land();
    draw();
    if (running) requestAnimationFrame(tick);
  };
  choose('filters', i => {
    size.to = filters[i][0];
    $('noiseSay').innerHTML = filters[i][1];
    if (still) { size.land(); draw(); }
    else if (!running) { running = true; last = performance.now(); requestAnimationFrame(tick); }
  });
  draw();
}

// delivery-checker. a made-up note with one wrong line. warfarin 1mg and 5mg is the mix-up i built it for
if ($('note')) $('note').addEventListener('click', e => {
  const row = e.target.closest('button');
  if (!row || $('note').classList.contains('done')) return;
  if (row.hasAttribute('data-wrong')) {
    $('note').classList.add('done');
    $('noteSay').innerHTML = 'Got it. My checker stopped 41 of 41.<br><span class="y">Plus 44 needless questions.</span>';
  } else {
    row.classList.remove('no'); void row.offsetWidth; row.classList.add('no');
    $('noteSay').textContent = 'That one matches.';
  }
});

// early-warning. about 1 alarm in 10 was right, in a hospital it had never seen
if ($('alarms')) {
  const real = Math.floor(Math.random() * 10);
  let tries = 0;
  $('alarms').innerHTML = Array.from({ length: 10 }, (_, i) => `<button type="button" aria-label="Alarm ${i + 1}"></button>`).join('');
  $('alarms').addEventListener('click', e => {
    const i = [...$('alarms').children].indexOf(e.target.closest('button'));
    if (i < 0 || $('alarms').classList.contains('done') || e.target.className) return;
    tries++;
    e.target.className = i === real ? 'yes' : 'false';
    if (i === real || tries === 5) {
      $('alarms').children[real].className = 'yes';
      $('alarms').classList.add('done');
      $('alarmSay').innerHTML = 'It warns about 13 hours early.<br><span class="y">Only 1 alarm in 10 is right.</span>';
    } else $('alarmSay').textContent = ['False alarm. Again.', 'False too.', 'And that one.', 'Now you know how a nurse feels.'][tries - 1];
  });
}

// the strip of pictures. it is a normal scroller, the arrows just help it along
document.querySelectorAll('.shelf').forEach(shelf => {
  const strip = shelf.querySelector('.strip'), arrows = [...shelf.querySelectorAll('.arrows button')];
  const ends = () => {
    arrows[0].disabled = strip.scrollLeft < 8;
    arrows[1].disabled = strip.scrollLeft > strip.scrollWidth - strip.clientWidth - 8;
  };
  arrows.forEach(a => {
    a.innerHTML = `<svg viewBox="0 0 18 18" aria-hidden="true"><path d="${a.dataset.go < 0 ? 'M11.5 3l-6 6 6 6' : 'M6.5 3l6 6-6 6'}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    a.addEventListener('click', () => strip.scrollBy({ left: a.dataset.go * (strip.children[1].offsetLeft - strip.children[0].offsetLeft), behavior: still ? 'auto' : 'smooth' }));
  });
  strip.addEventListener('scroll', ends, { passive: true });
  new ResizeObserver(ends).observe(strip);
});

// the years. every stop is in the page already, the slider picks which one you see
if ($('path')) {
  const stops = [...$('path').children], show = () => stops.forEach((li, i) => li.classList.toggle('now', i === +$('when').value));
  $('when').addEventListener('input', show);
  show();
}

// the projects page. pick a kind and the cards move to where they belong
if ($('cards')) {
  const kinds = [null, 'try', 'trials', 'patients', 'work'], cards = [...$('cards').children];
  cards.forEach((c, i) => { c.style.viewTransitionName = 'card' + i; });
  choose('pick', i => {
    const sort = () => cards.forEach(c => { c.hidden = i > 0 && c.dataset.in !== kinds[i]; });
    document.startViewTransition && !still ? document.startViewTransition(sort) : sort();
  });
}

// camera safe mode, the small version
if ($('safe')) $('safe').addEventListener('change', () => $('film').classList.toggle('safe', $('safe').checked));

// the study. same rows, real scans or blank ones. mean over 3 seeds
if ($('race')) {
  const rows = [['ResNet-34', 0.1245, 0.1147], ['VGG-16', 0.1211, 0.0909], ['Med3D', 0.0936, 0.1047]];
  $('race').innerHTML = rows.map(([name]) => `<div><span>${name}</span><u><i></i></u><b></b></div>`).join('');
  const show = blank => [...$('race').children].forEach((row, k) => {
    const v = rows[k][1 + blank];
    row.querySelector('i').style.width = v / 0.14 * 100 + '%';
    row.querySelector('b').textContent = v.toFixed(4);
    row.classList.toggle('blank', !!blank);
  });
  choose('fed', show);
  show(0);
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

// the short page shows one pile at a time
pile('pile', 99, 5);
choose('who', i => {
  pile('pile', i ? 3 : 99, i ? 11 : 5);
  $('pileSay').innerHTML = i ? '<span class="y">3.4% are one of a kind.</span>' : '99.5% are one of a kind.';
});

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
    ask.innerHTML = jump || unlike ? `${v} lb. I ask the hospital.`
      : v === 172 ? '172 lb. Nothing to ask.'
      : `<span class="y">${v} lb. A slip this small gets through.</span>`;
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

/* 9. the menu. on a phone the links fold away behind one button */

const bar = document.querySelector('.float');
if (bar) {
  document.documentElement.classList.add('js');
  const nav = bar.querySelector('nav'), more = document.createElement('button');
  nav.id = 'links';
  more.className = 'more';
  more.type = 'button';
  more.setAttribute('aria-controls', 'links');
  more.innerHTML = '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3 6.5l6 6 6-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const set = open => {
    nav.classList.toggle('shown', open);
    more.setAttribute('aria-expanded', open);
    more.setAttribute('aria-label', open ? 'Close the menu' : 'Open the menu');
  };
  more.addEventListener('click', () => set(!nav.classList.contains('shown')));
  nav.addEventListener('click', e => e.target.closest('a') && set(false));
  document.addEventListener('pointerdown', e => bar.contains(e.target) || set(false));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('shown')) { set(false); more.focus(); } });
  nav.before(more);
  set(false);
}

// the menu greys out the part of the page you are in

const parts = [...document.querySelectorAll('.float nav a[href^="#"]')].map(a => [a, $(a.hash.slice(1))]);
if (parts.length) {
  const where = () => {
    const end = innerHeight + scrollY >= document.body.scrollHeight - 4;
    const now = parts.filter(([, part]) => end || part.getBoundingClientRect().top < innerHeight * 0.4).pop();
    parts.forEach(p => p === now ? p[0].setAttribute('aria-current', 'location') : p[0].removeAttribute('aria-current'));
  };
  addEventListener('scroll', where, { passive: true });
  where();
}

// iphones only show the pressed state if something on the page listens for touch
document.addEventListener('touchstart', () => {}, { passive: true });

scan();
if ($('thread')) thread();
tablets();
