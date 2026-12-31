// アドリブ練習の伴奏。コード進行を小節ごとに繰り返し、コード・ベース・ドラムをその場で合成して鳴らす
import { scaleNotes, spell, roman } from './theory.js';
import { CHORDS } from './chords.js';
import { audio, pluckAt } from './sound.js';

const prog = (name, tip, scales, bars, swing = false) => ({ name, tip, scales, swing, bars: bars.split(' ').map((b) => b.split(':')) });
// bars は1小節に1つで「度数:コードの種類」。scales は合うスケールで、先頭を最初に選ぶ
const MINOR = ['minorPentatonic', 'blues', 'minor'], MAJOR = ['majorPentatonic', 'major'];
export const PROGRESSIONS = {
  minorTwo: prog('マイナー: 2つのコード', '最初はこれがおすすめです。2小節ずつ、2つのコードを行き来します。', MINOR, '1:minor 1:minor b7:major b7:major'),
  minorLoop: prog('マイナー: ロックの定番', '下がって戻る、ロックでよく使う進行です。', MINOR, '1:minor b7:major b6:major b7:major'),
  minorBasic: prog('マイナー: Ⅰ・Ⅳ・Ⅴ', 'マイナーキーの中心になる3つのコードです。', MINOR, '1:minor 4:minor 5:minor 1:minor'),
  dorian: prog('マイナー: ファンク風', 'セブンスの2つのコードです。ドリアンの6の音が、2つめのコードの3度になります。', ['minorPentatonic', 'dorian', 'blues'], '1:minor7 1:minor7 4:seven 4:seven'),
  marunouchi: prog('マイナー: 丸の内進行', 'おしゃれな響きの定番です。メジャーキーで数えると ⅣM7・Ⅲ7・Ⅵm7・Ⅰ7 です。2つめのコードの3度はペンタトニックにない音なので、小さい丸をねらうと進行らしく聞こえます。', MINOR, 'b6:major7 5:seven 1:minor7 b3:seven'),
  blues: prog('ブルース: 12小節', '3連のはねたリズムです。12小節で1周します。', ['minorPentatonic', 'blues', 'majorPentatonic', 'mixolydian'], '1:seven 1:seven 1:seven 1:seven 4:seven 4:seven 1:seven 1:seven 5:seven 4:seven 1:seven 5:seven', true),
  majorTwo: prog('メジャー: 2つのコード', '明るい響きで、2小節ずつ2つのコードを行き来します。', MAJOR, '1:major 1:major 4:major 4:major'),
  majorPop: prog('メジャー: ポップの定番', 'ポップスでよく使う4つのコードです。', MAJOR, '1:major 5:major 6:minor 4:major'),
  canon: prog('メジャー: カノン進行', '8小節で1周します。', MAJOR, '1:major 5:major 6:minor 3:minor 4:major 1:major 4:major 5:major'),
  twoFive: prog('メジャー: ツーファイブワン', 'ジャズでよく使う進行です。', ['major', 'majorPentatonic'], '2:minor7 5:seven 1:major7 1:major7'),
};

/** 進行をそのキーのコードにする。[{ name, numeral, notes }] */
export function chordsOf(id, key, scale) {
  const home = scaleNotes(key, scale)[0].name;
  return PROGRESSIONS[id].bars.map(([degree, type]) => {
    const { suffix, degrees } = CHORDS[type], notes = spell(spell(home, degree)[0].name, degrees);
    return { name: notes[0].name + suffix, numeral: roman(degree) + suffix, notes };
  });
}

/** 楽器1つ分の音。高さは freq から to まで動かせる */
function tone(ctx, out, at, { type = 'sine', freq, to = freq, level, length, attack = 0.005 }) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (to !== freq) o.frequency.exponentialRampToValueAtTime(to, at + 0.09);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(level, at + attack);
  g.gain.exponentialRampToValueAtTime(level * 0.25, at + length * 0.85);
  g.gain.linearRampToValueAtTime(0, at + length);
  o.connect(g).connect(out); o.start(at); o.stop(at + length + 0.02);
}
const noises = new WeakMap();
function hiss(ctx, out, at, cut, level, length) {
  if (!noises.has(ctx)) {
    const b = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noises.set(ctx, b);
  }
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noises.get(ctx); f.type = 'highpass'; f.frequency.value = cut;
  g.gain.setValueAtTime(level, at); g.gain.exponentialRampToValueAtTime(0.001, at + length);
  s.connect(f).connect(g).connect(out); s.start(at); s.stop(at + length);
}
const ROOM = 0.85; // お手本と重なっても音が割れないための余裕
export const SOLO = 0.55; // お手本の音の大きさ
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

/** 1小節分を鳴らす。beat は1拍の秒数 */
export function playBar(ctx, out, chord, at, beat, { swing, drums }) {
  const back = swing ? 2 / 3 : 1 / 2; // 裏拍の位置
  // コードはギターのソロより低めに置き、ソロの邪魔をしない。4つの音のコードは、ルートをベースに任せて濁りを避ける
  const pad = chord.notes.slice(chord.notes.length > 3 ? 1 : 0).map((n) => 50 + ((n.pitch - 50) % 12 + 12) % 12), root = 33 + ((chord.notes[0].pitch - 33) % 12 + 12) % 12;
  const hits = swing ? [[0, 0.9], [1 + back, 0.6], [2, 0.9], [3 + back, 0.3]] : [[0, 1.4], [1.5, 1], [2.5, 1.4]];
  for (const [b, length] of hits) for (const m of pad) {
    tone(ctx, out, at + b * beat, { type: 'triangle', freq: hz(m), level: 0.075, length: length * beat, attack: 0.012 });
    tone(ctx, out, at + b * beat, { freq: hz(m + 12), level: 0.018, length: length * beat * 0.7, attack: 0.012 });
  }
  const fifth = root + (chord.notes[2].pitch - chord.notes[0].pitch + 12) % 12;
  const bass = swing ? [[0, root], [1, root], [2, fifth], [3, root]] : [[0, root], [1.5, root], [2, root], [3, fifth]];
  for (const [b, m] of bass) {
    tone(ctx, out, at + b * beat, { type: 'triangle', freq: hz(m), level: 0.24, length: beat * 0.8 });
    tone(ctx, out, at + b * beat, { freq: hz(m + 12), level: 0.07, length: beat * 0.5 }); // 小さなスピーカーでも聞こえるように
  }
  if (!drums) return;
  for (const b of swing ? [0, 2] : [0, 2, 2.5]) tone(ctx, out, at + b * beat, { freq: 130, to: 48, level: 0.4, length: 0.16, attack: 0.002 });
  for (const b of [1, 3]) { hiss(ctx, out, at + b * beat, 1500, 0.16, 0.15); tone(ctx, out, at + b * beat, { freq: 190, level: 0.12, length: 0.08, attack: 0.002 }); }
  for (let b = 0; b < 4; b++) { hiss(ctx, out, at + b * beat, 7500, 0.07, 0.05); hiss(ctx, out, at + (b + back) * beat, 7500, 0.045, 0.04); }
}

/** 伴奏の再生。hooks: song() 進行とコード / bpm() / drums() / lick(小節) お手本の音 / sing() お手本を鳴らすか / note(小節, 何番目, 音) お手本の位置 / show(小節, 拍) 小節は予備の数え拍では -1 / state(鳴っているか) */
export function createBacking(hooks) {
  let ctx, out, timer = null, bar = 0, first = 0, next = 0, level = 0.8, marks = [], turn = 0;
  function schedule() {
    // 画面が裏に回るとタイマーが1秒に1回になるので、先の分まで予約する
    while (timer !== null && next < ctx.currentTime + (document.hidden ? 2.5 : 0.2)) {
      const { chords, swing } = hooks.song(), beat = 60 / hooks.bpm(), late = swing ? 1 / 6 : 0, at = Math.max(next, ctx.currentTime + 0.02);
      if (bar >= chords.length) bar = 0;
      if (bar < 0) for (let b = 0; b < 4; b++) tone(ctx, out, at + b * beat, { freq: b ? 1100 : 1600, level: 0.2, length: 0.05, attack: 0.002 });
      else playBar(ctx, out, chords[bar], at, beat, { swing, drums: hooks.drums() });
      for (let b = 0; b < 4; b++) marks.push({ at: at + b * beat, bar, beat: b });
      // はねる伴奏では、裏拍を同じだけ遅らせる
      if (bar >= 0) hooks.lick(bar).forEach((n, i) => {
        const from = n.b + (n.b % 1 ? late : 0), end = n.b + n.length, t = at + from * beat;
        if (hooks.sing()) pluckAt(ctx, out, n.midi, t, (end + (end % 1 ? late : 0) - from) * beat, SOLO);
        marks.push({ at: t, bar, i, note: n });
      });
      marks.sort((a, b) => a.at - b.at);
      next = at + 4 * beat;
      bar = bar < 0 ? first : bar + 1;
    }
  }
  function draw(mine) {
    if (mine !== turn) return;
    while (marks.length && marks[0].at <= ctx.currentTime - (ctx.outputLatency || 0)) {
      const m = marks.shift();
      if (m.note) hooks.note(m.bar, m.i, m.note); else hooks.show(m.bar, m.beat);
    }
    requestAnimationFrame(() => draw(mine));
  }
  function stop() {
    turn++;
    if (timer === null) return;
    clearInterval(timer); timer = null; marks = [];
    // 予約済みの音も、出口を閉じてまとめて止める
    const old = out;
    old.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
    setTimeout(() => old.disconnect(), 200);
    hooks.state(false);
  }
  return {
    stop,
    /** from 小節目から、4拍数えて始める */
    async start(from = 0) {
      stop();
      const mine = turn;
      ctx = await audio();
      if (mine !== turn) return;
      out = ctx.createGain(); out.gain.value = level * ROOM; out.connect(ctx.destination);
      first = from; bar = -1; next = ctx.currentTime + 0.1; marks = [];
      timer = setInterval(schedule, 40);
      hooks.state(true);
      schedule(); draw(mine);
    },
    /** 次に鳴らす小節を変える */
    jump(to) { if (bar < 0) first = to; else bar = to; },
    volume(v) { level = v; if (out) out.gain.value = v * ROOM; },
    get playing() { return timer !== null; },
  };
}
