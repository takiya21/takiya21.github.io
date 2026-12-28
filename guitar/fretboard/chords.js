// 6弦ルートと5弦ルートのコードの形。frets はルートのフレットからの差、fingers は指番号(1=人差し指〜4=小指)。どちらも6弦→1弦
import { KEYS, OPEN, FRETS, spellBest } from './theory.js';

const X = null;
const type = (group, name, suffix, degrees, scales, six, sixFingers, five, fiveFingers) =>
  ({ group, name, suffix, degrees, scales, forms: { 6: { frets: six, fingers: sixFingers }, 5: { frets: five, fingers: fiveFingers } } });

export const CHORDS = {
  major: type('3つの音', 'メジャー', '', '1 3 5', ['majorPentatonic', 'major', 'mixolydian'], [0, 2, 2, 1, 0, 0], '134211', [X, 0, 2, 2, 2, 0], 'x12341'),
  minor: type('3つの音', 'マイナー', 'm', '1 b3 5', ['minorPentatonic', 'minor', 'dorian'], [0, 2, 2, 0, 0, 0], '134111', [X, 0, 2, 2, 1, 0], 'x13421'),
  power: type('3つの音', 'パワーコード', '5', '1 5', ['minorPentatonic', 'majorPentatonic'], [0, 2, 2, X, X, X], '134xxx', [X, 0, 2, 2, X, X], 'x134xx'),
  sus4: type('3つの音', 'サスフォー', 'sus4', '1 4 5', ['mixolydian', 'major'], [0, 2, 2, 2, 0, 0], '123411', [X, 0, 2, 2, 3, 0], 'x12341'),
  sus2: type('3つの音', 'サスツー', 'sus2', '1 2 5', ['majorPentatonic', 'major'], [0, 2, 4, 4, 0, 0], '124411', [X, 0, 2, 2, 0, 0], 'x13411'),
  dim: type('3つの音', 'ディミニッシュ', 'dim', '1 b3 b5', ['locrian'], [0, 1, 2, 0, X, X], '1231xx', [X, 0, 1, 2, 1, X], 'x1243x'),
  aug: type('3つの音', 'オーギュメント', 'aug', '1 3 #5', [], [0, X, 2, 1, 1, X], '1x423x', [X, 0, -1, -2, -2, X], 'x3211x'),
  seven: type('セブンス', 'セブンス', '7', '1 3 5 b7', ['mixolydian', 'majorPentatonic', 'blues'], [0, 2, 0, 1, 0, 0], '131211', [X, 0, 2, 0, 2, 0], 'x13141'),
  minor7: type('セブンス', 'マイナーセブンス', 'm7', '1 b3 5 b7', ['minorPentatonic', 'dorian', 'minor'], [0, 2, 0, 0, 0, 0], '131111', [X, 0, 2, 0, 1, 0], 'x13121'),
  major7: type('セブンス', 'メジャーセブンス', 'M7', '1 3 5 7', ['major', 'majorPentatonic', 'lydian'], [0, X, 1, 1, 0, X], '1x342x', [X, 0, 2, 1, 2, 0], 'x13241'),
  minorMajor7: type('セブンス', 'マイナーメジャーセブンス', 'mM7', '1 b3 5 7', ['melodicMinor', 'harmonicMinor'], [0, 2, 1, 0, 0, 0], '132111', [X, 0, 2, 1, 1, 0], 'x14231'),
  seventhSus4: type('セブンス', 'セブンスサスフォー', '7sus4', '1 4 5 b7', ['mixolydian', 'minorPentatonic'], [0, 2, 0, 2, 0, 0], '131411', [X, 0, 2, 0, 3, 0], 'x13141'),
  halfDim: type('セブンス', 'ハーフディミニッシュ', 'm7(b5)', '1 b3 b5 b7', ['locrian'], [0, X, 0, 0, -1, X], '2x341x', [X, 0, 1, 0, 1, X], 'x1213x'),
  dim7: type('セブンス', 'ディミニッシュセブンス', 'dim7', '1 b3 b5 bb7', [], [0, X, -1, 0, -1, X], '2x131x', [X, 0, 1, -1, 1, X], 'x2314x'),
  six: type('6・9などを足した形', 'シックス', '6', '1 3 5 6', ['majorPentatonic', 'major'], [0, X, 2, 1, 2, 0], '1x3241', [X, 0, 2, 2, 2, 2], 'x13333'),
  minor6: type('6・9などを足した形', 'マイナーシックス', 'm6', '1 b3 5 6', ['dorian', 'melodicMinor'], [0, 2, 2, 0, 2, 0], '123141', [X, 0, 2, X, 1, 2], 'x13x24'),
  add9: type('6・9などを足した形', 'アドナインス', 'add9', '1 3 5 9', ['majorPentatonic', 'major'], [0, 2, 4, 1, 0, 0], '134211', [X, 0, 2, 4, 2, 0], 'x12431'),
  nine: type('6・9などを足した形', 'ナインス', '9', '1 3 5 b7 9', ['mixolydian', 'majorPentatonic', 'blues'], [0, 2, 0, 1, 0, 2], '131214', [X, 0, -1, 0, 0, 0], 'x21333'),
  minor9: type('6・9などを足した形', 'マイナーナインス', 'm9', '1 b3 5 b7 9', ['dorian', 'minorPentatonic', 'minor'], [0, 2, 0, 0, 0, 2], '131114', [X, 0, -2, 0, 0, X], 'x2134x'),
  major9: type('6・9などを足した形', 'メジャーナインス', 'M9', '1 3 5 7 9', ['major', 'majorPentatonic', 'lydian'], [0, X, 1, 1, 0, 2], '1x2314', [X, 0, -1, 1, 0, X], 'x2143x'),
  thirteen: type('6・9などを足した形', 'サーティーンス', '13', '1 3 5 b7 13', ['mixolydian', 'majorPentatonic'], [0, X, 0, 1, 2, X], '1x234x', [X, 0, 2, 0, 2, 2], 'x12134'),
  sevenSharp9: type('6・9などを足した形', 'セブンスシャープナインス', '7(#9)', '1 3 5 b7 #9', ['blues', 'minorPentatonic'], [0, 2, 0, 1, 3, 3], '131244', [X, 0, -1, 0, 1, X], 'x2134x'),
  sevenFlat9: type('6・9などを足した形', 'セブンスフラットナインス', '7(b9)', '1 3 5 b7 b9', ['phrygianDominant'], [0, 2, 0, 1, 0, 1], '131214', [X, 0, -1, 0, -1, X], 'x2131x'),
};

// 動かせない、開放弦を使う形。[フレット, 指]
const OPENS = {
  'C major': [['x32010', 'x32010']], 'G major': [['320003', '210003'], ['320033', '210034']],
  'C seven': [['x32310', 'x32410']], 'G seven': [['320001', '320001']], 'B seven': [['x21202', 'x21304']],
  'C major7': [['x32000', 'x32000']], 'G major7': [['320002', '320001']],
  'C add9': [['x32030', 'x21030'], ['x32033', 'x21034']], 'G add9': [['320203', '210304']],
  'C six': [['x32210', 'x42310']], 'G six': [['320000', '210000']],
  'A nine': [['x02423', 'x01412']], 'A aug': [['x03221', 'x04231']],
  'E halfDim': [['010030', '010040']], 'E dim7': [['012020', '012030']],
};

export const ZONES = { low: { name: 'ロー', from: 0, to: 4 }, middle: { name: 'ミドル', from: 5, to: 11 }, high: { name: 'ハイ', from: 12, to: FRETS } };
const zoneOf = (fret) => Object.keys(ZONES).find((z) => fret >= ZONES[z].from && fret <= ZONES[z].to);

export const chordNotes = (key, id) => spellBest(key, CHORDS[id].degrees);

/** そのコードの押さえ方を、低い順に全部。frets と fingers は1弦→6弦(弾かない弦は null) */
export function formsOf(key, id) {
  const out = [];
  const add = (string, root, frets, fingers, open) => out.push({ string, root, open, zone: zoneOf(root), frets: frets.reverse(), fingers: fingers.reverse() });
  for (const [f, g] of OPENS[`${KEYS[key][0]} ${id}`] ?? []) {
    const frets = [...f].map((c) => (c === 'x' ? null : Number(c))), string = f[0] === 'x' ? 5 : 6;
    add(string, frets[6 - string], frets, [...g].map((c) => (c === 'x' ? null : Number(c))), true);
  }
  for (const string of [6, 5]) {
    const { frets, fingers } = CHORDS[id].forms[string], base = (key - OPEN[string - 1] % 12 + 12) % 12;
    for (const root of [base, base + 12]) {
      const at = frets.map((f) => (f === null ? null : f + root));
      if (at.some((f) => f !== null && (f < 0 || f > FRETS))) continue;
      // 0フレットでは人差し指のセーハがいらないので、指を1本ずつずらす
      add(string, root, at, [...fingers].map((c, i) => (at[i] === null ? null : at[i] === 0 ? 0 : Number(c) - (root === 0 ? 1 : 0))), false);
    }
  }
  return out.sort((a, b) => a.root - b.root || b.open - a.open || b.string - a.string);
}
