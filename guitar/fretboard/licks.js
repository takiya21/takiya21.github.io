// アドリブ練習のお手本フレーズ。伴奏のコード・スケール・場所から組み立てるので、どれを変えても合うフレーズになる
import { OPEN, positions, scaleNotes } from './theory.js';

export const LICKS = {
  none: { name: 'なし', tip: '自分で自由に弾きます。' },
  root: { name: 'ルートで止める', tip: 'コードが替わる1拍目を、コードのルートに合わせます。最初はこれから始めます。' },
  third: { name: '3度で止める', tip: '1拍目をコードの3度に合わせます。ルートで止めるより、コードの明るさや暗さがはっきり出ます。' },
  talk: { name: '問いかけと答え', tip: '1小節目は途中の音で止め、2小節目はルートで終わります。すき間には自分の音を入れてみてください。' },
  arp: { name: 'コードの音を上がる', tip: 'コードの音を下から順に弾き、次のコードへつなぎます。' },
  run: { name: '8分でつなげる', tip: '8分音符で動き続け、小節の頭だけコードの音に合わせます。遅いテンポから始めてください。' },
};

/** はしごの i 番目から j 番目へ、間に n 個はさんで進む道。となりへ進むのを基本にし、余る分は寄り道する */
function path(i, j, n, size) {
  const steps = n + 1, far = Math.abs(j - i), slack = steps - far;
  if (slack < 0) return Array.from({ length: n }, (_, k) => Math.round(i + ((j - i) * (k + 1)) / steps));
  if (slack === 0) return Array.from({ length: n }, (_, k) => i + Math.sign(j - i) * (k + 1));
  const go = (from, to, side) => {
    const out = [], away = slack >> 1, odd = slack % 2;
    let at = from;
    if (!away) { // 1つだけ余るときは、着く音を1つ越えてから戻る
      for (let k = 0; k < n; k++) out.push(at += (k ? 1 : 2) * -side);
      return out;
    }
    for (let k = 0; k < away; k++) out.push(at += side * (k === 0 && odd ? 2 : 1));
    while (out.length < n) out.push(at -= side);
    return out;
  };
  const sides = i === j ? [1, -1] : [-Math.sign(j - i)];
  for (const side of sides) {
    for (const way of [go(i, j, side), go(j, i, -side).reverse()]) if (way.every((k) => k >= 0 && k < size)) return way;
  }
  // 寄り道が場所の端に当たるときは、端で折り返す。となりの音に着くよう、1か所だけ1つ飛ばす
  for (const start of [...sides, ...sides.map((x) => -x)]) for (let skip = -1; skip < n; skip++) {
    const out = [];
    let at = i, side = start;
    for (let k = 0; k < n; k++) {
      const by = k === skip ? 2 : 1;
      if (at + side * by < 0 || at + side * by >= size) side = -side;
      out.push(at += side * by);
    }
    if (Math.abs(at - j) === 1) return out;
  }
  return Array.from({ length: n }, (_, k) => (i + k + 1) % size);
}

/** フレーズを小節ごとに返す。[[{ b: 拍, length, string, fret, midi, n: 音名, land: 着地の音か }]] */
export function lickOf(id, chords, key, scale, position) {
  if (id === 'none') return chords.map(() => []);
  const box = positions(key, scale)[(position || 1) - 1], names = scaleNotes(key, scale);
  const spot = (string, fret) => ({ string, fret, midi: OPEN[string - 1] + fret });
  const tidy = (all) => [...new Map(all.map((s) => [s.midi, s])).values()].sort((a, b) => a.midi - b.midi);
  // ソロらしく聞こえる、1〜4弦だけを使う
  const steps = tidy(box.spots.filter((s) => s.string <= 4).map((s) => spot(s.string, s.fret)));
  const mine = new Map(steps.map((s) => [s.midi, s]));
  const tones = chords.map((c) => {
    const all = [];
    for (let string = 4; string >= 1; string--) for (let fret = box.from; fret <= box.to; fret++) {
      const s = spot(string, fret), at = c.notes.findIndex((n) => n.pitch === s.midi % 12);
      if (at >= 0) all.push({ ...(mine.get(s.midi) ?? s), at });
    }
    return tidy(all);
  });
  const middle = steps[Math.floor(steps.length / 2)].midi;
  const nearest = (bar, wanted, midi, skip) => tones[bar].filter((t) => wanted.includes(t.at) && t.midi !== skip).sort((a, b) => Math.abs(a.midi - midi) - Math.abs(b.midi - midi) || b.midi - a.midi)[0];
  /** a から b へ、間の n 音をスケールの中で選ぶ */
  const between = (a, b, n) => {
    // 着地がスケールにない音のときも、間の音はスケールだけで弾く
    const at = (t) => steps.reduce((best, s, k) => (Math.abs(s.midi - t.midi) < Math.abs(steps[best].midi - t.midi) ? k : best), 0);
    return path(at(a), at(b), n, steps.length).map((k) => steps[k]);
  };
  // 着地する音を先に決める。前の音の近くを選ぶと、なめらかにつながる。8分のときは、同じ動きが続かないよう前と違う音にする
  const wanted = { root: () => [0], third: () => [1], talk: (i) => (i % 2 ? [0] : [1, 2]), arp: () => [0, 1], run: () => [0, 1, 2] }[id];
  const land = [];
  chords.forEach((_, i) => land.push(nearest(i, wanted(i), i ? land[i - 1].midi : middle, id === 'run' && i ? land[i - 1].midi : null)));
  if (id === 'arp') chords.forEach((_, i) => { // 上に3つ進める所から始める
    const all = tones[i], from = Math.min(all.findIndex((t) => t.midi === land[i].midi), all.length - 4);
    land[i] = all[Math.max(from, 0)];
  });
  return chords.map((c, i) => {
    const T = land[i], next = land[(i + 1) % chords.length], bar = [];
    const add = (b, length, s, on = false) => bar.push({ b, length, ...s, land: on, n: [...c.notes, ...names, ...chords[(i + 1) % chords.length].notes].find((x) => x.pitch === s.midi % 12).name });
    const lead = (from, a, n) => between(from, next, n).forEach((s, k) => add(a + k / 2, 0.5, s));
    if (id === 'root') { add(0, 2, T, true); lead(T, 2.5, 3); }
    if (id === 'third') {
      add(0, 1.5, T, true);
      add(1.5, 0.5, steps.find((s) => s.midi > T.midi) ?? steps.findLast((s) => s.midi < T.midi));
      add(2, 1, T, true); lead(T, 3, 2);
    }
    if (id === 'talk') { between(land[(i + chords.length - 1) % chords.length], T, 3).forEach((s, k) => add(0.5 + k / 2, 0.5, s)); add(2, 1.5, T, true); }
    if (id === 'arp') {
      const from = tones[i].findIndex((t) => t.midi === T.midi), up = [0, 1, 2, 3].map((k) => tones[i][from + k]);
      up.forEach((s, k) => add(k / 2, 0.5, s, true)); add(2, 1, up[2], true); lead(up[2], 3, 2);
    }
    if (id === 'run') { add(0, 0.5, T, true); lead(T, 0.5, 7); }
    return bar;
  });
}

/** 1小節分のTAB。横の位置は拍に合わせる */
export function lickTab(notes, chord, bar) {
  const y = (s) => 34 + (s - 1) * 17, x = (b) => 30 + b * 66;
  const lines = [1, 2, 3, 4, 5, 6].map((s) => `<path d="M14 ${y(s)}H292"/>`).join('');
  return `<svg class="tab" viewBox="0 0 306 150" role="img" aria-label="${bar + 1}小節目 ${chord.name}。${notes.map((n) => `${n.string}弦${n.fret}`).join('、')}"><text class="chord" x="14" y="13">${chord.name}</text>${lines}<path d="M14 ${y(1)}V${y(6)}M292 ${y(1)}V${y(6)}"/>${
    notes.map((n, i) => `<g data-n="${bar}-${i}"${n.land ? ' class="land"' : ''}><rect x="${x(n.b) - 11}" y="${y(n.string) - 8}" width="22" height="16"/><text x="${x(n.b)}" y="${y(n.string)}">${n.fret}</text><text class="name" x="${x(n.b)}" y="${y(6) + 20}">${n.n}</text></g>`).join('')}</svg>`;
}
