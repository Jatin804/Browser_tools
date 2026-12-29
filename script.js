const $ = s => document.querySelector(s);
const store = {
  get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
let theme = store.get('theme') === 'dark' ? 'dark' : 'light';
function applyTheme(next) {
  theme = next;
  document.documentElement.dataset.theme = theme;
  store.set('theme', theme);
  const btn = $('#theme');
  if (btn) {
    btn.setAttribute('aria-pressed', String(theme === 'dark'));
    btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  }
}
applyTheme(theme);

/* ---------- ASCII carpet (ripple simulation) ---------- */
const cv = $('#carpet'), ctx = cv.getContext('2d');
const GAP = 18, CHARS = '·:-=+*#%@';
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let cols, rows, cur, prev, raf = 0, last = null;

function resize() {
  const d = Math.min(devicePixelRatio || 1, 2);
  cv.width = innerWidth * d; cv.height = innerHeight * d;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.font = '13px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  cols = Math.ceil(innerWidth / GAP) + 2;
  rows = Math.ceil(innerHeight / GAP) + 2;
  cur = new Float32Array(cols * rows);
  prev = new Float32Array(cols * rows);
  draw();
}

function draw() {
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  let energy = 0;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const i = y * cols + x, h = cur[i], a = Math.min(Math.abs(h), 1);
    energy = Math.max(energy, a, Math.min(Math.abs(prev[i]), 1));
    ctx.fillStyle = theme === 'dark'
      ? `rgba(${Math.round(226 - 135 * a)},${Math.round(232 - 99 * a)},${Math.round(245 + 10 * a)},${.13 + a * .79})`
      : `rgba(${36 + 11 * a},${38 + 53 * a},${43 + 191 * a},${.16 + a * .75})`;
    const dx = ((cur[i + 1] || 0) - (cur[i - 1] || 0)) * 5;
    ctx.fillText(CHARS[Math.floor(a * (CHARS.length - 1))], x * GAP + dx, y * GAP - h * 7);
  }
  return energy;
}

function step() {
  for (let y = 1; y < rows - 1; y++) for (let x = 1; x < cols - 1; x++) {
    const i = y * cols + x;
    prev[i] = ((cur[i - 1] + cur[i + 1] + cur[i - cols] + cur[i + cols]) / 2 - prev[i]) * .95;
  }
  [cur, prev] = [prev, cur];
  raf = draw() > .02 ? requestAnimationFrame(step) : 0;
  if (!raf) { cur.fill(0); prev.fill(0); draw(); }
}

function push(px, py) {
  const x = Math.round(px / GAP), y = Math.round(py / GAP);
  if (x > 0 && y > 0 && x < cols - 1 && y < rows - 1) cur[y * cols + x] = 1.6;
}

function brush(e) {
  if (still) return;
  const p = { x: e.clientX, y: e.clientY }, from = last || p;
  const n = Math.max(1, Math.ceil(Math.hypot(p.x - from.x, p.y - from.y) / GAP));
  for (let i = 1; i <= n; i++) push(from.x + (p.x - from.x) * i / n, from.y + (p.y - from.y) * i / n);
  last = p;
  if (!raf) raf = requestAnimationFrame(step);
}
addEventListener('pointermove', brush, { passive: true });
addEventListener('pointerdown', e => { last = null; brush(e); }, { passive: true });
addEventListener('pointerup', () => last = null);
addEventListener('resize', resize);
resize();

/* ---------- Half-dial clock ---------- */
const NS = 'http://www.w3.org/2000/svg';
const pad = n => String(n).padStart(2, '0');
const CY = 320, RAD = Math.PI / 180;
const make = (tag, attrs, parent) => {
  const el = document.createElementNS(NS, tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  return parent.appendChild(el);
};

// One ring: 60 ticks that rotate, plus upright labels every 5
function ring(labelR, tickR, hide) {
  const ticks = make('g', {}, $('#rings'));
  for (let v = 0; v < 60; v++) make('line', {
    x1: tickR - (v % 5 ? 14 : 34), x2: tickR, y1: CY, y2: CY,
    transform: `rotate(${-v * 6} 0 ${CY})`
  }, ticks);
  const labels = Array.from({ length: 12 }, (_, i) => {
    const t = make('text', {}, $('#rings'));
    t.textContent = pad(i * 5);
    return t;
  });
  return value => {
    ticks.setAttribute('transform', `rotate(${value * 6} 0 ${CY})`);
    labels.forEach((t, i) => {
      const deg = (((value - i * 5) * 6 + 540) % 360) - 180;
      t.setAttribute('x', labelR * Math.cos(deg * RAD));
      t.setAttribute('y', CY + labelR * Math.sin(deg * RAD));
      t.style.opacity = Math.max(.15, 1 - Math.abs(deg) / 95);
      // hide labels behind the oval
      t.style.visibility = Math.abs(deg) < hide ? 'hidden' : 'visible';
    });
  };
}
const minuteRing = ring(295, 372, 14); // inner
const secondRing = ring(418, 492, 10); // outer

let shown = -1, shownMin = '';
function tick() {
  requestAnimationFrame(tick);
  if ($('#home').hidden) return;
  const d = new Date(), h = d.getHours(), m = d.getMinutes(), s = d.getSeconds();
  // glide to the new second during the first 300 ms
  const e = still ? 1 : Math.min(d.getMilliseconds() / 300, 1);
  const smooth = s - 1 + e * (2 - e);
  const key = s * 100 + Math.round(e * 30);
  if (key === shown) return;
  shown = key;
  secondRing(smooth);
  minuteRing(m + smooth / 60);
  $('#ss').textContent = pad(s);
  const minKey = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}-${h}-${m}`;
  if (minKey !== shownMin) {
    shownMin = minKey;
    $('#hh').textContent = pad(h % 12 || 12);
    $('#mm').textContent = pad(m);
    $('#ampm').textContent = h < 12 ? 'AM' : 'PM';
    $('#day').textContent = d.toLocaleDateString('en-GB', { weekday: 'long' });
    $('#date').textContent = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    $('#greet').textContent = h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  }
}
requestAnimationFrame(tick);

/* ---------- Weather (Open-Meteo, no API key) ---------- */
const cloud = '<path d="M18 46h29a10 10 0 0 0 1-20 16 16 0 0 0-31-2 11 11 0 0 0 1 22z"/>';
const ICONS = {
  sun: '<circle cx="32" cy="32" r="11"/><path d="M32 6v7M32 51v7M6 32h7M51 32h7M14 14l5 5M45 45l5 5M50 14l-5 5M19 45l-5 5"/>',
  moon: '<path d="M42 45A20 20 0 0 1 28 9a23 23 0 1 0 27 28 20 20 0 0 1-13 8z"/>',
  cloud,
  fog: '<path d="M10 22h44M16 32h40M8 42h38M18 52h34"/>',
  rain: cloud + '<path d="M22 52l-3 8M34 52l-3 8M46 52l-3 8"/>',
  snow: cloud + '<path d="M21 55h.1M33 59h.1M45 55h.1"/>',
  storm: cloud + '<path d="M34 44l-8 10h9l-6 9"/>'
};
const KINDS = {
  sun: ['Clear and sunny', 'A good day to step outside', '#3f86d9'],
  moon: ['Clear tonight', 'The stars should be out', '#27335f'],
  cloud: ['Today is cloudy', 'The sun may stay hidden', '#667080'],
  fog: ['Foggy out there', 'Drive slowly', '#8a919c'],
  rain: ['Rain around', 'Take an umbrella', '#3d5a78'],
  snow: ['Snow is falling', 'Dress warmly', '#7690ad'],
  storm: ['Thunderstorms', 'Stay indoors if you can', '#3b3553']
};
const kind = (c, day = 1) => c >= 95 ? 'storm' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'snow'
  : c >= 51 ? 'rain' : c >= 45 ? 'fog' : c >= 2 ? 'cloud' : day ? 'sun' : 'moon';
const icon = k => `<svg viewBox="0 0 64 66" role="img" aria-label="${k}">${ICONS[k]}</svg>`;

let place = store.get('place') || { lat: 23.26, lon: 77.41, name: 'Bhopal' };
let unit = store.get('unit') || 'celsius';
// only the two main panels: the small day tiles are left alone
const panels = () => document.querySelectorAll('.sky.card, .sky.big');
const say = msg => panels().forEach(el => el.textContent = msg);

async function weather() {
  if (!$('.sky.card b')) say('Loading weather…');
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=5&temperature_unit=${unit}`);
    if (!r.ok) throw 0;
    const { current: c, daily: w } = await r.json();
    const test = new URLSearchParams(location.search).get('sky');
    const k = Object.hasOwn(KINDS, test) ? test : kind(c.weather_code, c.is_day), [title, sub, tone] = KINDS[k];
    panels().forEach(el => {
      el.style.setProperty('--tone', tone);
      el.innerHTML = `<b>${Math.round(c.temperature_2m)}°</b>${icon(k)}<div><strong>${title}</strong><small>${sub}</small><small class="where"></small></div>`;
      el.querySelector('.where').textContent = place.name;
    });
    $('#stats').innerHTML = `<div>Feels like<br><strong>${Math.round(c.apparent_temperature)}°</strong></div><div>Humidity<br><strong>${c.relative_humidity_2m}%</strong></div><div>Wind<br><strong>${Math.round(c.wind_speed_10m)} km/h</strong></div>`;
    $('#days').innerHTML = w.time.map((t, i) => `<div class="sky" style="--tone:${KINDS[kind(w.weather_code[i])][2]};justify-content:center">${new Date(t + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short' })}${icon(kind(w.weather_code[i]))}<span>${Math.round(w.temperature_2m_max[i])}° / ${Math.round(w.temperature_2m_min[i])}°</span></div>`).join('');
  } catch {
    if (!$('.sky.card b')) say('Weather unavailable. Check your connection and reload.');
  }
}

$('#city').onsubmit = async e => {
  e.preventDefault();
  const name = $('#cityq').value.trim();
  if (!name) return;
  try {
    const r = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&name=${encodeURIComponent(name)}`)).json();
    const g = r.results?.[0];
    if (!g) return say('City not found. Try another spelling.');
    place = { lat: g.latitude, lon: g.longitude, name: g.name };
    store.set('place', place); weather();
  } catch { say('City search failed. Check your connection.'); }
};
$('#locate').onclick = () => navigator.geolocation?.getCurrentPosition(
  p => { place = { lat: p.coords.latitude, lon: p.coords.longitude, name: 'Your location' }; store.set('place', place); weather(); },
  () => say('Location is blocked. Type a city name instead.'));
$('#unit').onclick = () => { unit = unit === 'celsius' ? 'fahrenheit' : 'celsius'; store.set('unit', unit); weather(); };
weather();
setInterval(weather, 15 * 60 * 1000);

/* ---------- Search, links, URL sections ---------- */
const ENGINES = {
  google: ['Google', 'https://www.google.com/search?q=', '<path d="M18.5 8.25A7.5 7.5 0 1 0 19.5 12h-7"/>'],
  ddg: ['DuckDuckGo', 'https://duckduckgo.com/?q=', '<path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"/><circle cx="12" cy="11" r="2"/>'],
  brave: ['Brave', 'https://search.brave.com/search?q=', '<path d="M12 3l6.5 3.5-1.5 9L12 21l-5-5.5-1.5-9L12 3z"/><path d="M9 10l3 2 3-2M12 12v5"/>'],
  bing: ['Bing', 'https://www.bing.com/search?q=', '<path d="M7 4v13l5 3 5-3v-4.5L11 10v4"/>'],
  perplexity: ['Perplexity', 'https://www.perplexity.ai/search?q=', '<path d="M12 3v18M5 8l14 8M19 8L5 16"/><rect x="7" y="7" width="10" height="10" rx="1.5"/>'],
  wiki: ['Wikipedia', 'https://en.wikipedia.org/w/index.php?search=', '<circle cx="12" cy="12" r="8.5"/><path d="M3.8 9.5h16.4M3.8 14.5h16.4M12 3.5a12 12 0 0 1 0 17M12 3.5a12 12 0 0 0 0 17"/>']
};
let engine = Object.hasOwn(ENGINES, store.get('engine')) ? store.get('engine') : 'google';

function renderEngine() {
  const [name, , svg] = ENGINES[engine];
  $('#engbtn').innerHTML = `<svg class="eicon" viewBox="0 0 24 24" aria-hidden="true">${svg}</svg><span class="ename">${name}</span><svg class="chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>`;
  $('#engbtn').setAttribute('aria-label', `Search engine: ${name}`);
  $('#q').placeholder = `Search ${name} or type a web address`;
  $('#engmenu').innerHTML = Object.entries(ENGINES).map(([id, [label, , path]]) =>
    `<button type="button" role="option" data-id="${id}" aria-selected="${id === engine}"><svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg><span>${label}</span><svg class="check" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-6"/></svg></button>`
  ).join('');
}

function toggleMenu(open) {
  const next = open ?? $('#engmenu').hidden;
  $('#engmenu').hidden = !next;
  $('#engbtn').setAttribute('aria-expanded', String(next));
}

$('#engbtn').onclick = () => toggleMenu();
$('#engbtn').onkeydown = e => {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  e.preventDefault();
  toggleMenu(true);
  ($('#engmenu [aria-selected="true"]') || $('#engmenu [role="option"]'))?.focus();
};
$('#engmenu').onclick = e => {
  const opt = e.target.closest('[data-id]');
  if (!opt) return;
  engine = opt.dataset.id;
  store.set('engine', engine);
  renderEngine();
  toggleMenu(false);
  $('#q').focus();
};
$('#engmenu').onkeydown = e => {
  const opts = [...$('#engmenu').querySelectorAll('[role="option"]')];
  const i = opts.indexOf(document.activeElement);
  if (e.key === 'ArrowDown') { e.preventDefault(); opts[(i + 1) % opts.length]?.focus(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); opts[(i - 1 + opts.length) % opts.length]?.focus(); }
  else if (e.key === 'Home') { e.preventDefault(); opts[0]?.focus(); }
  else if (e.key === 'End') { e.preventDefault(); opts[opts.length - 1]?.focus(); }
};
addEventListener('pointerdown', e => { if (!$('#engmenu').hidden && !e.target.closest('.eng')) toggleMenu(false); });
renderEngine();

$('#search').onsubmit = e => {
  e.preventDefault();
  const v = $('#q').value.trim();
  if (!v) return;
  const hasScheme = /^https?:\/\/\S+$/i.test(v);
  const isLocal = /^(localhost|(\d{1,3}\.){3}\d{1,3})(:\d+)?([\/?#]\S*)?$/i.test(v);
  const isDomain = /^([\w-]+\.)+[a-z]{2,}(:\d+)?([\/?#]\S*)?$/i.test(v);
  location.href = hasScheme ? v : isLocal ? 'http://' + v : isDomain ? 'https://' + v : ENGINES[engine][1] + encodeURIComponent(v);
};

addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('#engmenu').hidden) { toggleMenu(false); return $('#engbtn').focus(); }
  if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || $('#home').hidden) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return;
  e.preventDefault();
  $('#q').focus();
});

// Edit this list to add your own sites
const LINKS = { Google: 'google.com', YouTube: 'youtube.com', Gmail: 'mail.google.com', GitHub: 'github.com', LinkedIn: 'linkedin.com', Wikipedia: 'wikipedia.org', WhatsApp: 'web.whatsapp.com', Maps: 'maps.google.com' };
$('#tiles').innerHTML = Object.entries(LINKS).map(([n, u]) => `<a href="https://${u}">${n}</a>`).join('');

function route() {
  toggleMenu(false);
  const id = ['weather', 'links'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home';
  document.querySelectorAll('section').forEach(s => s.hidden = s.id !== id);
}
addEventListener('hashchange', route);
route();

/* ---------- Theme toggle & synced radial fill ---------- */
const themeBtn = $('#theme');
themeBtn.onclick = () => {
  const next = theme === 'dark' ? 'light' : 'dark';
  const r = themeBtn.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const endR = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));

  const switchNow = () => { applyTheme(next); draw(); };

  if (still) return switchNow();

  if (document.startViewTransition) {
    const vt = document.startViewTransition(switchNow);
    vt.ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endR}px at ${x}px ${y}px)`] },
        { duration: 620, easing: 'cubic-bezier(.22, 1, .36, 1)', pseudoElement: '::view-transition-new(root)' }
      );
    }).catch(() => {});
    return;
  }

  themeBtn.classList.remove('ripple');
  void themeBtn.offsetWidth;
  themeBtn.classList.add('ripple');
  const wipe = document.createElement('div');
  wipe.style.cssText = `position:fixed;inset:0;z-index:25;pointer-events:none;background:${next === 'dark' ? '#0f1218' : '#fff'}`;
  document.body.appendChild(wipe);
  const anim = wipe.animate(
    { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endR}px at ${x}px ${y}px)`] },
    { duration: 480, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'forwards' }
  );
  anim.finished.then(() => {
    switchNow();
    wipe.animate({ opacity: [1, 0] }, { duration: 160, easing: 'ease-out' }).finished.then(() => wipe.remove());
  });
};