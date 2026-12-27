// 譜面の切り替わりを判定する。画面にもサーバーにも依存しないので、テストからも同じものを使う。
//
// 考え方:
//  - 周囲より濃い(暗い背景なら明るい)点を「インク」とみなす。色が変わっただけならインクの形は変わらない。
//  - 長い縦線(再生カーソル、小節線)と長い横線(弦、帯の縁)は比較から外す。
//  - 残った数字や記号の変化が、割合と横方向の広がりの両方で大きいときだけ「譜面が変わった」とする。

export const ANALYSIS_WIDTH = 960;
const RADIUS = 6;
const ROW_BINS = 24;

export function thresholds(sensitivity) {
  const s = Math.min(10, Math.max(1, Math.round(sensitivity)));
  return {
    ratio: [0.3, 0.22, 0.16, 0.12, 0.09, 0.067, 0.05, 0.035, 0.012, 0.003][s - 1],
    spread: s >= 10 ? 1 : s >= 9 ? 2 : 3,
  };
}

/** RGBA画像から、数字や記号の位置を取り出す */
export function analyze(rgba, w, h, prevPolarity = 0) {
  const n = w * h;
  const best = new Float32Array(n);
  const hist = new Uint32Array(256);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const g = (rgba[i * 4] * 77 + rgba[i * 4 + 1] * 150 + rgba[i * 4 + 2] * 29) >> 8;
    hist[g]++; sum += g;
  }
  let median = 0;
  for (let acc = 0; median < 256; median++) { acc += hist[median]; if (acc * 2 >= n) break; }
  const lean = median - sum / n;
  // 1: 明るい背景に暗い譜面、-1: 暗い背景に明るい譜面
  const polarity = prevPolarity && Math.abs(lean) < 8 ? prevPolarity : lean >= 0 ? 1 : -1;

  const integral = new Float64Array((w + 1) * (h + 1));
  for (let ch = 0; ch < 3; ch++) {
    for (let y = 0; y < h; y++) {
      let row = 0;
      for (let x = 0; x < w; x++) {
        row += rgba[(y * w + x) * 4 + ch];
        integral[(y + 1) * (w + 1) + x + 1] = integral[y * (w + 1) + x + 1] + row;
      }
    }
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - RADIUS), y1 = Math.min(h, y + RADIUS + 1);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - RADIUS), x1 = Math.min(w, x + RADIUS + 1);
        const total = integral[y1 * (w + 1) + x1] - integral[y0 * (w + 1) + x1]
          - integral[y1 * (w + 1) + x0] + integral[y0 * (w + 1) + x0];
        const d = polarity * (total / ((y1 - y0) * (x1 - x0)) - rgba[(y * w + x) * 4 + ch]);
        const i = y * w + x;
        if (d > best[i]) best[i] = d;
      }
    }
  }

  const chist = new Uint32Array(256);
  for (let i = 0; i < n; i++) chist[Math.min(255, best[i] | 0)]++;
  let level = 255;
  for (let acc = 0; level > 0; level--) { acc += chist[level]; if (acc >= n * 0.02) break; }
  const hi = Math.min(80, Math.max(25, level * 0.45));
  const lo = hi * 0.5;

  const strong = new Uint8Array(n), weak = new Uint8Array(n);
  let ink = 0;
  for (let i = 0; i < n; i++) {
    if (best[i] > lo) weak[i] = 1;
    if (best[i] > hi) { strong[i] = 1; ink++; }
  }

  // 長い縦線・横線を探して、周囲ごと比較対象から外す
  const masked = new Uint8Array(n);
  const vRun = Math.max(20, Math.round(h * 0.18));
  const hRun = Math.max(20, Math.round(w * 0.023));
  const mask = (x0, x1, y0, y1) => {
    for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) {
      masked.fill(1, y * w + Math.max(0, x0), y * w + Math.min(w, x1));
    }
  };
  for (let x = 0; x < w; x++) {
    for (let y = 0, start = 0; y <= h; y++) {
      if (y < h && weak[y * w + x]) continue;
      if (y - start >= vRun) mask(x - 4, x + 5, start - 4, y + 4);
      start = y + 1;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0, start = 0; x <= w; x++) {
      if (x < w && weak[y * w + x]) continue;
      if (x - start >= hRun) mask(start, x, y - 1, y + 2);
      start = x + 1;
    }
  }

  const near = new Uint8Array(n); // 1点ぶんのにじみを許すため、少し太らせたインク
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!weak[y * w + x]) continue;
      for (let yy = Math.max(0, y - 1); yy <= Math.min(h - 1, y + 1); yy++) {
        for (let xx = Math.max(0, x - 1); xx <= Math.min(w - 1, x + 1); xx++) near[yy * w + xx] = 1;
      }
    }
  }

  let marks = 0;
  const bins = new Float32Array(w * ROW_BINS); // 横流れの追跡用。列ごとの大まかな形
  for (let y = 0; y < h; y++) {
    const b = Math.floor((y * ROW_BINS) / h);
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (strong[i] && !masked[i]) { marks++; bins[x * ROW_BINS + b]++; }
    }
  }
  return { w, h, polarity, level, strong, masked, near, marks, bins, blank: ink < n * 0.003 || marks < 12 };
}

/** 2つの譜面の違い。ratio: 変わった割合、spread: 変化が横に何か所へ広がっているか */
export function difference(a, b) {
  if (a.w !== b.w || a.h !== b.h || a.polarity !== b.polarity) return { ratio: 1, spread: 99 };
  const { w, h } = a;
  const cols = new Uint16Array(w);
  let changed = 0;
  for (let i = 0; i < w * h; i++) {
    if (a.masked[i] || b.masked[i]) continue;
    if ((a.strong[i] && !b.near[i]) || (b.strong[i] && !a.near[i])) { changed++; cols[i % w]++; }
  }
  let spread = 0, start = -1, last = -1;
  const close = () => { if (start >= 0) spread += Math.ceil((last - start + 1) / 40); };
  for (let x = 0; x < w; x++) {
    if (cols[x] < 2) continue;
    if (start < 0 || x - last > 12) { close(); start = x; }
    last = x;
  }
  close();
  return { ratio: changed / Math.max(1, a.marks, b.marks), spread };
}

function isDifferent(d, limit, factor = 1) {
  return d.ratio >= limit.ratio * factor && (d.spread >= limit.spread || d.ratio >= 0.5);
}

/** a が左へ何点ぶん流れて b になったか */
function findShift(a, b, predicted, reach) {
  const { w } = a;
  const from = Math.max(-Math.round(w * 0.6), Math.round(predicted - reach * 0.4));
  const to = Math.min(Math.round(w * 0.6), Math.round(predicted + reach));
  const scores = [];
  let best = 0;
  for (let dx = from; dx <= to; dx++) {
    let same = 0, all = 0;
    const x0 = Math.max(0, -dx), x1 = Math.min(w, w - dx);
    for (let k = x0 * ROW_BINS, e = x1 * ROW_BINS, o = dx * ROW_BINS; k < e; k++) {
      const p = a.bins[k + o], q = b.bins[k];
      if (p > q) { same += q; all += p; } else { same += p; all += q; }
    }
    const score = all < 12 ? 0 : same / all;
    scores.push(score);
    if (score > best) best = score;
  }
  // 同じ音型の繰り返しで候補が並ぶときは、これまでの速さに一番近いものを選ぶ
  let shift = 0, nearest = Infinity;
  scores.forEach((s, i) => {
    if (s < best * 0.93) return;
    const dist = Math.abs(from + i - predicted) - s * 6;
    if (dist < nearest) { nearest = dist; shift = from + i; }
  });
  return { shift, score: best };
}

export class Detector {
  constructor({ mode = 'page', sensitivity = 5, settleMs = 500 } = {}) {
    this.mode = mode;
    this.settleMs = settleMs;
    this.setSensitivity(sensitivity);
    this.saved = null;      // 最後に保存した譜面
    this.candidate = null;  // 落ち着くのを待っている譜面
    this.anchor = null;     // 横流れの基準
    this.since = 0;         // 最後の保存から流れた量(判定用の画像での点数)
    this.polarity = 0;
    this.unsettledT = null;
  }

  setSensitivity(s) { this.limit = thresholds(s); }

  /**
   * 1コマ分を判定する。
   * save: 今のコマを保存 / savePrevious: 1つ前のコマを保存
   */
  process(rgba, w, h, t) {
    const cur = analyze(rgba, w, h, this.polarity);
    this.polarity = cur.polarity;
    this.current = cur;
    const out = this.mode === 'scroll' ? this.#scroll(cur, t) : this.#page(cur, t);
    this.previousT = t;
    return { save: false, savePrevious: false, blank: cur.blank, score: 0, unsettledMs: 0, ...out };
  }

  #page(cur, t) {
    const c = this.candidate;
    const moved = !c || c.blank !== cur.blank
      || (!cur.blank && (isDifferent(difference(c, cur), this.limit, 0.6)
        || Math.abs(c.level - cur.level) > Math.max(6, c.level * 0.12)));
    if (moved) {
      this.candidate = cur;
      this.candidateT = t;
      this.unsettledT ??= t;
    }
    const diff = this.saved && !cur.blank ? difference(this.saved, cur) : null;
    const score = diff ? diff.ratio : cur.blank ? 0 : 1;
    if (t - this.candidateT < this.settleMs) return { score, unsettledMs: t - this.unsettledT };
    const moving = this.unsettledT !== null;
    this.unsettledT = null;
    if (cur.blank) { this.saved = null; return { score }; } // 何もない画面を挟んだら、次は同じ譜面でも繰り返し
    if (diff && !isDifferent(diff, this.limit)) return { score };
    if (!moving) {
      // ゆっくりしたフェードの始まり。いったん落ち着くのを待ち直す
      this.candidate = cur; this.candidateT = this.unsettledT = t;
      return { score };
    }
    this.saved = cur;
    return { save: true, score };
  }

  #scroll(cur, t) {
    const { w } = cur;
    if (cur.blank) {
      const savePrevious = this.#hasUnsaved(w);
      const shift = this.since;
      this.anchor = null; this.since = 0;
      return { savePrevious, shift };
    }
    if (!this.anchor) {
      this.#rebase(cur); this.since = 0;
      return { save: true, shift: null };
    }
    const dt = Math.max(1, t - (this.previousT ?? t));
    const reach = Math.max(w * 0.12, Math.min(w * 0.5, dt * w * 0.0012));
    const m = findShift(this.anchor, cur, this.offset + this.velocity * dt, reach);
    if (m.score < 0.35) {
      // つながらない = 場面が切り替わった。見失う直前までを保存し、次のコマで落ち着いていれば撮り直す
      const savePrevious = !this.lost && this.#hasUnsaved(w);
      const shift = this.since;
      this.#rebase(cur); this.since = 0; this.lost = true;
      return { savePrevious, shift, score: 0, lost: true };
    }
    const step = m.shift - this.offset;
    this.velocity = this.velocity * 0.6 + (step / dt) * 0.4;
    this.offset = m.shift;
    this.since += step;
    if (Math.abs(this.offset) > w * 0.15) {
      const v = this.velocity;
      this.#rebase(cur); this.velocity = v;
    }
    const shift = this.since;
    const score = Math.abs(shift) / w;
    if (this.lost) {
      this.lost = false; this.since = 0;
      return { save: true, shift: null, score };
    }
    if (Math.abs(shift) + Math.abs(step) > w * 0.78) {
      this.since = 0;
      return { save: true, shift, score };
    }
    return { shift, score };
  }

  #rebase(cur) { this.anchor = cur; this.offset = 0; this.velocity = 0; }
  #hasUnsaved(w) { return !!this.anchor && Math.abs(this.since) > w * 0.05; }

  /** 手動で今のコマを保存したとき。同じ譜面を自動でもう1枚撮らないようにする */
  markSaved() {
    const shift = this.mode === 'scroll' && this.anchor ? this.since : null;
    if (this.current && !this.current.blank) this.saved = this.current;
    this.since = 0;
    return shift;
  }

  /** 停止したとき、まだ保存していない残りがあれば true */
  finish(w) {
    return { save: this.mode === 'scroll' && this.#hasUnsaved(w), shift: this.since };
  }
}
