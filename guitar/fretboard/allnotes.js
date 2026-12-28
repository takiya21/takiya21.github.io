// 指板の全部の場所に、実際に鳴る音を高さ(オクターブ)付きで描く
import { OPEN, FRETS } from './theory.js';
import { pluck } from './sound.js';

const STEP = 58, LEFT = 74, TOP = 26, GAP = 38; // もとの指板と同じ寸法
const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const xOf = (fret) => (fret === 0 ? 40 : LEFT + (fret - 0.5) * STEP), yOf = (string) => TOP + (string - 1) * GAP;

/** 鳴る音。使う音(notes)はその書き方で、ほかは#で書く。C4が真ん中のド、A4が440Hz */
export function soundAt(string, fret, notes = []) {
  const midi = OPEN[string - 1] + fret, note = notes.find((n) => n.pitch === midi % 12), name = note?.name ?? SHARPS[midi % 12];
  const off = [...name.slice(1)].reduce((n, c) => n + (c === '#' ? 1 : -1), 0);
  return { midi, note, name, octave: Math.floor((midi - off) / 12) - 1, hertz: 440 * 2 ** ((midi - 69) / 12) };
}

/** box に全部の音の指板を描く。notes の音に色を付け、先頭の音をルートの色にする */
export function drawAll(box, notes) {
  const p = [];
  for (let f = 0; f <= FRETS; f++) p.push(`<path class="${f ? 'fret' : 'nut'}" d="M${LEFT + f * STEP} ${yOf(1)}V${yOf(6)}"/><text class="no" x="${xOf(f)}" y="${yOf(6) + 38}">${f}</text>`);
  for (let s = 1; s <= 6; s++) p.push(`<path class="string" stroke-width="${0.8 + s * 0.35}" d="M${LEFT} ${yOf(s)}H${LEFT + FRETS * STEP}"/><text class="no" x="10" y="${yOf(s)}">${s}</text>`);
  for (let s = 1; s <= 6; s++) for (let f = 0; f <= FRETS; f++) {
    const a = soundAt(s, f, notes), kind = !a.note ? 'other' : a.note === notes[0] ? 'root' : 'tone';
    p.push(`<g class="dot ${kind}" data-midi="${a.midi}"><title>${s}弦 ${f}フレット: ${a.name}${a.octave}（${a.hertz.toFixed(1)}Hz）</title><circle cx="${xOf(f)}" cy="${yOf(s)}" r="16"/><text x="${xOf(f)}" y="${yOf(s)}">${a.name}<tspan class="octave" dy="3">${a.octave}</tspan></text></g>`);
  }
  box.innerHTML = `<svg viewBox="0 0 ${LEFT + FRETS * STEP + 14} ${TOP + 5 * GAP + 52}" role="img" aria-label="全部の場所の音">${p.join('')}</svg>`;
  let timer;
  box.onclick = (e) => {
    const dot = e.target.closest('.dot');
    if (!dot) return;
    clearTimeout(timer);
    box.querySelector('.now')?.classList.remove('now');
    dot.classList.add('now');
    pluck([Number(dot.dataset.midi)]);
    timer = setTimeout(() => dot.classList.remove('now'), 500);
  };
}

/** 2つの指板の横位置をそろえる */
export function scrollTogether(a, b) {
  const follow = (from, to) => from.addEventListener('scroll', () => { if (Math.abs(to.scrollLeft - from.scrollLeft) > 1) to.scrollLeft = from.scrollLeft; });
  follow(a, b); follow(b, a);
}
