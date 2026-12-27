// 星のデータ: https://github.com/ofrohn/d3-celestial （LICENSE.txt）
// 岐阜市から見上げた星空を、星座早見盤と同じ向き（上が北、左が東）で描く
const LAT = 35.42, LON = 136.76;
const RAD = Math.PI / 180, HOUR = 3600e3;
const canvas = document.getElementById("sky");
const slider = document.getElementById("sky-time");
const label = document.getElementById("sky-label");
const zenith = document.getElementById("sky-zenith");
const reset = document.getElementById("sky-now");
const ctx = canvas.getContext("2d");
const clock = new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
let sky, now = Date.now();

// 地方恒星時（度）
const sidereal = t => (280.46061837 + 360.98564736629 * (t / 864e5 + 2440587.5 - 2451545) + LON) % 360;

// 赤経・赤緯から盤面の位置へ。中心が天頂、縁が地平線
function project([ra, dec], lst) {
  const h = (lst - ra) * RAD, d = dec * RAD, p = LAT * RAD;
  const up = Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(h);
  const north = Math.cos(p) * Math.sin(d) - Math.sin(p) * Math.cos(d) * Math.cos(h);
  const east = -Math.cos(d) * Math.sin(h);
  const r = Math.acos(Math.max(-1, Math.min(1, up))) / (Math.PI / 2);
  const n = Math.hypot(north, east) || 1;
  return { x: -east / n * r, y: -north / n * r, r };
}

// B-V色指数による星の色。青白い星から赤い星まで
const color = bv => bv < 0 ? "#b9ccff" : bv < .3 ? "#dfe7ff" : bv < .6 ? "#fffdf4" : bv < 1 ? "#fff0c2" : bv < 1.4 ? "#ffd596" : "#ffb37c";

function draw(t) {
  const size = canvas.clientWidth, dpr = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(size * dpr)) canvas.width = canvas.height = Math.round(size * dpr);
  const rim = size < 480 ? 24 : 32, R = size / 2 - rim, lst = sidereal(t);
  const at = p => [p.x * R, p.y * R];
  ctx.setTransform(dpr, 0, 0, dpr, size / 2 * dpr, size / 2 * dpr);
  ctx.clearRect(-size, -size, size * 2, size * 2);

  // 縁の目盛りと方角
  const font = getComputedStyle(document.body).fontFamily;
  ctx.fillStyle = "#2b4192";
  ctx.beginPath(); ctx.arc(0, 0, size / 2, 0, 7); ctx.fill();
  ctx.strokeStyle = "#8fa3e0"; ctx.lineWidth = 1;
  ctx.beginPath();
  for (let a = 0; a < 360; a += 5) {
    if (a % 90 === 0) continue;
    const s = Math.sin(a * RAD), c = Math.cos(a * RAD), l = a % 15 ? 5 : 10;
    ctx.moveTo(s * R, c * R); ctx.lineTo(s * (R + l), c * (R + l));
  }
  ctx.stroke();
  ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = `700 ${rim * .56}px ${font}`;
  for (const [c, x, y] of [["北", 0, -1], ["東", -1, 0], ["南", 0, 1], ["西", 1, 0]]) ctx.fillText(c, x * (R + rim / 2), y * (R + rim / 2));

  ctx.fillStyle = "#060b24";
  ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.fill();
  ctx.save(); ctx.clip();

  const k = Math.max(.62, R / 300);

  // 天の川。濃いところほど点が多い
  ctx.fillStyle = "#a9b8f0"; ctx.globalAlpha = .42;
  for (const m of sky.milkyway) {
    const p = project(m, lst);
    if (p.r < 1) { ctx.beginPath(); ctx.arc(...at(p), 1.05 * k, 0, 7); ctx.fill(); }
  }
  ctx.globalAlpha = 1;

  ctx.strokeStyle = "#4a61b0"; ctx.lineWidth = 1;
  ctx.beginPath();
  for (const c of sky.constellations) for (const line of c.lines) line.forEach((p, i) => {
    const q = project(p, lst), a = i && project(line[i - 1], lst);
    if (i && (q.r < 1 || a.r < 1)) { ctx.moveTo(...at(a)); ctx.lineTo(...at(q)); }
  });
  ctx.stroke();

  for (const [ra, dec, mag, bv] of sky.stars) {
    const p = project([ra, dec], lst);
    if (p.r > 1) continue;
    ctx.fillStyle = color(bv);
    ctx.globalAlpha = mag > 4.5 ? .6 : 1;
    ctx.beginPath(); ctx.arc(...at(p), Math.max(.5, 6.4 * 10 ** (-.145 * (mag + 1))) * k, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // 主な星座から順に、重ならない名前だけを書く
  const px = size < 480 ? 11 : 13, boxes = [];
  ctx.font = `600 ${px}px ${font}`; ctx.fillStyle = "#cdd8ff"; ctx.strokeStyle = "#060b24"; ctx.lineWidth = 4; ctx.lineJoin = "round";
  let top = null;
  for (const c of sky.constellations) {
    const p = project(c.at, lst);
    if (c.rank < 3 && (!top || p.r < top.r)) top = { r: p.r, name: c.name };
    const [x, y] = at(p), w = ctx.measureText(c.name).width / 2 + 4;
    if (c.rank > 2 || Math.hypot(Math.abs(x) + w, y) > R - 4) continue;
    if (boxes.some(b => Math.abs(b.x - x) < b.w + w && Math.abs(b.y - y) < px * 1.5)) continue;
    boxes.push({ x, y, w });
    ctx.strokeText(c.name, x, y); ctx.fillText(c.name, x, y);
  }
  label.textContent = clock.format(t);
  zenith.textContent = top.name;
}

const chosen = () => now + slider.value * 60e3;
function update() {
  draw(chosen());
  slider.setAttribute("aria-valuetext", label.textContent);
  reset.hidden = slider.value === "0";
}

sky = await (await fetch(canvas.dataset.src)).json();
sky.constellations.sort((a, b) => a.rank - b.rank);
await document.fonts.ready;

let intro = !matchMedia("(prefers-reduced-motion: reduce)").matches;
slider.addEventListener("input", () => { intro = false; update(); });
reset.addEventListener("click", () => { slider.value = 0; now = Date.now(); update(); slider.focus(); });
new ResizeObserver(() => { if (!intro) update(); }).observe(canvas);
setInterval(() => { now = Date.now(); if (!intro) update(); }, 60e3);

// 開いたとき一度だけ、4時間前の空から今の空まで回す
const start = performance.now();
(function spin(f) {
  if (!intro) return update();
  const u = Math.min(1, Math.max(0, f - start) / 1800);
  draw(now - 4 * HOUR * (1 - u) ** 3);
  if (u < 1) requestAnimationFrame(spin); else { intro = false; update(); }
})(start);
