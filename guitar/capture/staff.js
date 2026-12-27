// 画像の中から、TABの線(等間隔に並ぶ5〜6本の横線)がある場所を見つける。
// 弾く人の映像の上にTABが重なって出る動画で、TABの部分だけを見比べるために使う。

const STEP = 3; // 上下この点数だけ離れた所と比べて、線かどうかを決める

/** 1行の中で、線の点が最も密に並ぶ区間。数字で途切れるのは許し、まばらな雑音は入れない */
function longest(flags, from, w, minLength) {
  let best = 0, x0 = 0, x1 = 0, sum = 0, start = 0;
  for (let x = 0; x < w; x++) {
    sum += flags[from + x] ? 1 : -1;
    if (sum <= 0) { sum = 0; start = x + 1; } else if (sum > best) { best = sum; x0 = start; x1 = x + 1; }
  }
  return x1 - x0 >= minLength ? { x0, x1, on: (x1 - x0 + best) / 2 } : null;
}

/** TABの線がある場所を {x0, x1, y0, y1, bg} の並びで返す。なければ空 */
export function findStaffs(rgba, w, h) {
  const g = new Uint8Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = (rgba[i * 4] * 77 + rgba[i * 4 + 1] * 150 + rgba[i * 4 + 2] * 29) >> 8;
  const found = [];
  for (const polarity of [1, -1]) { // 明るい背景に暗い線、暗い背景に明るい線
    const flags = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const up = Math.max(0, y - STEP) * w, down = Math.min(h - 1, y + STEP) * w;
      for (let x = 0; x < w; x++) {
        const v = g[y * w + x];
        if (polarity * (g[up + x] - v) > 6 && polarity * (g[down + x] - v) > 6) flags[y * w + x] = 1;
      }
    }
    const lines = [];
    for (let y = 1; y < h - 1; y++) {
      const run = longest(flags, y * w, w, Math.max(60, w * 0.1));
      if (!run) continue;
      const before = lines.at(-1);
      if (before && y - before.last <= 1) { // にじんで太くなった線は1本にまとめる
        before.last = y;
        before.sum += y * run.on; before.weight += run.on;
        before.y = before.sum / before.weight; // にじみの中心
        if (run.on > before.on) Object.assign(before, run);
      } else lines.push({ ...run, y, last: y, sum: y * run.on, weight: run.on });
    }
    const used = new Set();
    const groups = [];
    for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
      const gap = lines[j].y - lines[i].y;
      if (gap < 6 || gap > h / 4) continue;
      const near = Math.max(2, gap * 0.1), set = [lines[i], lines[j]];
      const alike = (l) => {
        const a = lines[i], common = Math.min(a.x1, l.x1) - Math.max(a.x0, l.x0);
        return common >= 0.7 * Math.min(a.x1 - a.x0, l.x1 - l.x0);
      };
      if (!alike(lines[j])) continue;
      for (let k = j + 1; k < lines.length && set.length < 6; k++) {
        if (Math.abs(lines[k].y - set.at(-1).y - gap) <= near && alike(lines[k])) set.push(lines[k]);
      }
      if (set.length >= 5) groups.push(set);
    }
    groups.sort((a, b) => b.length - a.length || b[0].on - a[0].on);
    for (const set of groups) {
      if (set.some((l) => used.has(l))) continue;
      const gap = (set.at(-1).y - set[0].y) / (set.length - 1);
      const x0 = Math.max(0, Math.round(Math.min(...set.map((l) => l.x0)))), x1 = Math.min(w, Math.max(...set.map((l) => l.x1)));
      // 線と線の間がほぼ同じ色なら譜面。ギターの弦や服のしわは、ここで落ちる
      const between = [];
      for (let k = 1; k < set.length; k++) {
        const y = Math.round((set[k - 1].y + set[k].y) / 2);
        for (let x = x0; x < x1; x += 2) between.push(g[y * w + x]);
      }
      const middle = [...between].sort((a, b) => a - b)[between.length >> 1];
      if (between.filter((v) => Math.abs(v - middle) < 24).length < between.length * 0.7) continue;
      set.forEach((l) => used.add(l));
      found.push({ x0, x1, y0: Math.max(0, Math.round(set[0].y - gap * 0.7)), y1: Math.min(h, Math.round(set.at(-1).y + gap * 0.7)), bg: middle });
    }
  }
  return found;
}

/** 譜面の背景と同じ色が続くかぎり外へ広げる。線の外にある棒・旗・コード名も比べるため */
function grow(rgba, w, h, s) {
  const plain = (x0, x1, y0, y1) => {
    let same = 0, all = 0;
    for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) {
      const i = (y * w + x) * 4;
      if (Math.abs(((rgba[i] * 77 + rgba[i + 1] * 150 + rgba[i + 2] * 29) >> 8) - s.bg) < 24) same++;
      all++;
    }
    return same >= all * 0.6;
  };
  let { x0, x1, y0, y1 } = s;
  while (y0 > 0 && plain(x0, x1, y0 - 1, y0)) y0--;
  while (y1 < h && plain(x0, x1, y1, y1 + 1)) y1++;
  while (x0 > 0 && plain(x0 - 1, x0, y0, y1)) x0--;
  while (x1 < w && plain(x1, x1 + 1, y0, y1)) x1++;
  return { ...s, x0, x1, y0, y1 };
}

/** TABの外側を背景の色で塗りつぶした写しを返す */
export function keepStaffs(rgba, w, h, staffs) {
  const out = new Uint8ClampedArray(rgba.length).fill(255);
  for (let i = 0; i < w * h; i++) out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = staffs[0].bg;
  for (const s of staffs.map((one) => grow(rgba, w, h, one))) {
    for (let y = s.y0; y < s.y1; y++) out.set(rgba.subarray((y * w + s.x0) * 4, (y * w + s.x1) * 4), (y * w + s.x0) * 4);
  }
  return out;
}

const LOST_MS = 1200; // 一瞬だけ線を見失っても、TABが消えたとは扱わない

/** 1つの範囲について、TABが出ているかを見張り、判定に渡す画像を作る */
export class StaffWatcher {
  constructor(mode = 'page') { this.mode = mode; this.seenT = -Infinity; }

  /** pixels: 判定に渡す画像(見失った直後は null = このコマは飛ばす)、present: 線が見えているか */
  look(rgba, w, h, t) {
    const staffs = findStaffs(rgba, w, h);
    if (staffs.length) {
      this.seenT = t;
      return { present: true, pixels: this.mode === 'scroll' ? rgba : keepStaffs(rgba, w, h, staffs) };
    }
    if (t - this.seenT < LOST_MS) return { present: false, pixels: null };
    return { present: false, pixels: new Uint8ClampedArray(rgba.length).fill(255) };
  }
}
