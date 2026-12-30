// 音名、スケール、ポジションの計算
const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'], NATURAL = [0, 2, 4, 5, 7, 9, 11];
export const OPEN = [64, 59, 55, 50, 45, 40]; // 1弦→6弦の開放弦(MIDIの番号)
export const FRETS = 22;
export const KEYS = [['C'], ['C#', 'Db'], ['D'], ['D#', 'Eb'], ['E'], ['F'], ['F#', 'Gb'], ['G'], ['G#', 'Ab'], ['A'], ['A#', 'Bb'], ['B']];
export const SCALES = {
  major: { group: '基本', name: 'メジャー', degrees: '1 2 3 4 5 6 7', about: '明るい響きの、いちばん基本になるスケールです。' },
  minor: { group: '基本', name: 'マイナー', degrees: '1 2 b3 4 5 b6 b7', about: '暗い響きの基本のスケールです（ナチュラルマイナー）。' },
  majorPentatonic: { group: '基本', name: 'メジャーペンタトニック', degrees: '1 2 3 5 6', about: 'メジャーから4と7を抜いた5音です。ぶつかる音が少なく、明るい曲のソロに使いやすいスケールです。' },
  minorPentatonic: { group: '基本', name: 'マイナーペンタトニック', degrees: '1 b3 4 5 b7', about: 'ロックやブルースのソロの定番の5音です。最初に覚えるならこれがおすすめです。' },
  blues: { group: '基本', name: 'ブルース', degrees: '1 b3 4 b5 5 b7', box: 'minorPentatonic', about: 'マイナーペンタトニックにb5を足したスケールです。b5は伸ばさず、隣の音へつなぐ音として使います。' },
  harmonicMinor: { group: 'マイナーの仲間', name: 'ハーモニックマイナー', degrees: '1 2 b3 4 5 b6 7', about: 'マイナーの7番目を半音上げたスケールです。マイナーキーのV7のコードでよく使います。' },
  phrygianDominant: { group: 'マイナーの仲間', name: 'フリジアンドミナント', degrees: '1 b2 3 4 5 b6 b7', about: 'ハーモニックマイナーを5番目の音から始めたスケールです。マイナーキーのV7や、7(b9)のコードの上で使います。' },
  melodicMinor: { group: 'マイナーの仲間', name: 'メロディックマイナー', degrees: '1 2 b3 4 5 6 7', about: 'マイナーの6番目と7番目を半音上げたスケールです（上りの形）。' },
  dorian: { group: 'モード', name: 'ドリアン', degrees: '1 2 b3 4 5 6 b7', about: 'マイナーの6番目を半音上げた、少し明るいマイナーです。' },
  phrygian: { group: 'モード', name: 'フリジアン', degrees: '1 b2 b3 4 5 b6 b7', about: 'マイナーの2番目を半音下げた、スペイン風の響きです。' },
  lydian: { group: 'モード', name: 'リディアン', degrees: '1 2 3 #4 5 6 7', about: 'メジャーの4番目を半音上げた、浮遊感のある響きです。' },
  mixolydian: { group: 'モード', name: 'ミクソリディアン', degrees: '1 2 3 4 5 6 b7', about: 'メジャーの7番目を半音下げたスケールです。7thコードの上で使います。' },
  locrian: { group: 'モード', name: 'ロクリアン', degrees: '1 b2 b3 4 b5 b6 b7', about: '5番目も半音下がった不安定な響きです。m7(b5)のコードの上で使います。' },
};

const shift = (s) => [...s].reduce((n, c) => n + (c === '#' ? 1 : c === 'b' ? -1 : 0), 0);
const pitchOf = (name) => (NATURAL[LETTERS.indexOf(name[0])] + shift(name.slice(1)) + 12) % 12;

export function spell(root, degrees) {
  return degrees.split(' ').map((degree) => {
    const n = (parseInt(degree.replace(/^[#b]+/, ''), 10) - 1) % 7, letter = (LETTERS.indexOf(root[0]) + n) % 7;
    const pitch = (pitchOf(root) + NATURAL[n] + shift(degree.match(/^[#b]*/)[0]) + 12) % 12;
    const off = ((pitch - NATURAL[letter] + 18) % 12) - 6;
    return { degree, pitch, name: LETTERS[letter] + (off > 0 ? '#'.repeat(off) : 'b'.repeat(-off)) };
  });
}

/** 度数を音名にする。C#とDbのように2通りに書けるキーは、#やbが少ない方で書く */
export function spellBest(key, degrees) {
  const cost = (notes) => notes.reduce((n, a) => n + (a.name.length - 1) ** 2, 0);
  return KEYS[key].map((root) => spell(root, degrees)).sort((a, b) => cost(a) - cost(b))[0];
}
export const scaleNotes = (key, scale) => spellBest(key, SCALES[scale].degrees);

// 5音や6音のスケールは、同じキーの7音のスケールからコードを作る
const PARENT = { majorPentatonic: 'major', minorPentatonic: 'minor', blues: 'minor' };
export const roman = (degree) => degree.replace(/\d/, (n) => 'ⅠⅡⅢⅣⅤⅥⅦ'[n - 1]);
const TRIADS = { '4,7': '', '3,7': 'm', '3,6': 'dim', '4,8': 'aug' };
/** そのキーのコードを、スケールの順に7つ。音を1つおきに3つ重ねて作る */
export function keyChords(key, scale) {
  const base = scaleNotes(key, PARENT[scale] ?? scale);
  return base.map((root, i) => {
    const notes = [0, 2, 4].map((n) => base[(i + n) % 7]);
    const suffix = TRIADS[notes.slice(1).map((n) => (n.pitch - root.pitch + 12) % 12).join()];
    return { suffix, name: root.name + suffix, numeral: roman(root.degree) + suffix, notes };
  });
}

/** ポジション。[{ spots: [{ string, fret }], from, to }]。1番は6弦のルートから始まる */
export function positions(key, scale) {
  const box = SCALES[scale].box, base = scaleNotes(key, box ?? scale), size = base.length, per = size === 5 ? 2 : 3;
  const extra = box ? scaleNotes(key, scale).filter((n) => !base.some((b) => b.pitch === n.pitch)) : [];
  return base.map((first, i) => {
    let midi = OPEN[5] + ((first.pitch - OPEN[5]) % 12 + 12) % 12, k = i;
    const spots = [];
    for (let string = 6; string >= 1; string--) for (let j = 0; j < per; j++) {
      spots.push({ string, fret: midi - OPEN[string - 1] });
      const now = base[k % size].pitch, next = base[++k % size].pitch;
      midi += (next - now + 12) % 12;
    }
    const lift = Math.min(...spots.map((s) => s.fret)) < 0 ? 12 : 0;
    for (const s of spots) s.fret += lift;
    let from = Math.min(...spots.map((s) => s.fret)), to = Math.max(...spots.map((s) => s.fret));
    const heard = spots.map((s) => OPEN[s.string - 1] + s.fret), low = Math.min(...heard), high = Math.max(...heard);
    // 足す音は範囲の中で押さえられる所に置き、なければ1フレットだけ外に広げる
    const far = (s) => Math.max(from - s.fret, s.fret - to, 0);
    const added = [];
    for (let m = low; m <= high; m++) if (extra.some((n) => n.pitch === m % 12)) {
      added.push(OPEN.map((open, s) => ({ string: s + 1, fret: m - open })).filter((s) => s.fret >= 0).sort((a, b) => far(a) - far(b) || b.string - a.string)[0]);
    }
    spots.push(...added);
    from = Math.min(from, ...added.map((s) => s.fret)); to = Math.max(to, ...added.map((s) => s.fret));
    return { spots, from, to };
  });
}

/** 同じ形を、12フレット上や下でも弾ける分だけ並べる */
export const repeats = (p) => [-12, 0, 12].filter((d) => p.from + d >= 0 && p.to + d <= FRETS);
