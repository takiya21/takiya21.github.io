// マイナーペンタトニックのポジション1で弾く練習フレーズ。フレットは6弦のルートからの差で持ち、全部のキーで使う
import { OPEN, FRETS, scaleNotes } from './theory.js';

// bars の音は「弦-フレットの差」。前の h=ハンマリング p=プリング /=スライド、後ろの b=チョーキング(全音上げる)。
// 1小節は4拍で、最後の音を小節の終わりまで伸ばす。per は1拍に弾く音の数。fingers は決まった指があるときだけ書く
export const PHRASES = [
  { id: '初級1', aim: 'ルートから出て、ルートに戻る', bars: ['4-2 3-0 3-2 3-0 4-2'], next: 'テンポ60で、最後のルートを伸ばして止められたら次へ。' },
  { id: '初級2', aim: '同じ出だしで、終わり方を変える', bars: ['2-0 3-2 3-0 4-2', '2-0 3-2 3-0 4-0 4-2'], next: '3つめの終わり方を自分で作れたら次へ。' },
  { id: '中級1', aim: '3音ずつ下がる', per: 3, bars: ['1-3 1-0 2-3 1-0 2-3 2-0 2-3 2-0 3-2 2-0 3-2 3-0', '4-2'], next: '1拍に3音ずつ弾きます。どの音からでも始められたら次へ。' },
  { id: '中級2', aim: 'ハンマリングとプリングでなめらかに', bars: ['3-0 3-h2 2-0 3-2 3-p0 4-2'], next: 'h は叩いて、p は引っかけて鳴らします。テンポ80で弾けたら次へ。' },
  { id: '上級1', aim: 'チョーキングで表情をつける', bars: ['3-2b 2-0 2-3 2-0 3-2 3-0 4-2'], next: 'b は弦を押し上げ、次の音と同じ高さにします。高さがそろったら次へ。' },
  { id: '上級2', aim: '隣のポジションへ滑らせる', bars: ['4-2 3-0 3-2 3-/4 2-3 2-5'], fingers: [3, 1, 3, 3, 2, 4], next: '/ は薬指を押さえたまま滑らせます。同じ道を戻れたら次へ。' },
  { id: '上級3', aim: 'コードに合わせて最後の音を変える', chords: [0, 4], bars: ['2-0 3-2 3-0 4-2 3-0', '2-0 3-2 3-0 4-2 4-0'], next: '1小節目は3度、2小節目はコードのルートで止めます。伴奏のコードが替わる所で合わせます。' },
];

/** そのキーで弾ける場所(6弦のルートのフレット)。最初に選ぶのは、開放弦を使わないいちばん低い場所 */
export function phrasePlaces(key) {
  const base = (key - OPEN[5] % 12 + 12) % 12;
  return [base, base + 12].filter((f) => f + 5 <= FRETS);
}
export const firstPlace = (key) => phrasePlaces(key).findIndex((f) => f > 0);

/** フレーズをそのキーの音にする。bars[小節][音] = { string, fret, text, midi, finger, n, beats } */
export function phraseOf(index, key, root) {
  const p = PHRASES[index], scale = scaleNotes(key, 'minorPentatonic'), per = p.per ?? 2;
  let count = 0;
  const bars = p.bars.map((bar) => bar.split(' ').map((s, i, all) => {
    const [, string, before, gap, after] = s.match(/^(\d)-([hp/]?)(\d)(b?)$/), fret = root + Number(gap), midi = OPEN[string - 1] + fret + (after ? 2 : 0);
    const finger = fret === 0 ? 0 : p.fingers?.[count] ?? (root === 0 ? Number(gap) : { 0: 1, 2: 3, 3: 4 }[gap]);
    count++;
    return { string: Number(string), fret, text: before + fret + after, midi, finger, n: scale.find((a) => a.pitch === midi % 12), beats: i === all.length - 1 ? 4 - i / per : 1 / per };
  }));
  return { ...p, bars, chords: p.chords?.map((i) => scale[i].name + (i ? '' : 'm')) };
}

/** TAB譜の絵。上が1弦、下に音名 */
export function tab(p) {
  const W = 540, y = (s) => 30 + (s - 1) * 20, notes = p.bars.flat().length, slot = Math.min(58, (W - 40 - p.bars.length * 12) / notes), out = [];
  let x = 26, i = 0;
  p.bars.forEach((bar, b) => {
    if (p.chords) out.push(`<text class="chord" x="${x + 2}" y="10">${p.chords[b]}</text>`);
    for (const n of bar) {
      const at = x + slot / 2, wide = n.text.length * 10 + 4;
      out.push(`<g data-i="${i++}"><rect x="${at - wide / 2}" y="${y(n.string) - 9}" width="${wide}" height="18"/><text x="${at}" y="${y(n.string)}">${n.text}</text><text class="name" x="${at}" y="${y(6) + 26}">${n.n.name}</text></g>`);
      x += slot;
    }
    x += 6;
    out.push(`<path d="M${x} ${y(1)}V${y(6)}"/>`);
    x += 6;
  });
  const lines = [1, 2, 3, 4, 5, 6].map((s) => `<path d="M20 ${y(s)}H${x - 6}"/><text class="name" x="8" y="${y(s)}">${s}</text>`);
  return `<svg class="tab" viewBox="0 0 ${W} ${y(6) + 38}" role="img" aria-label="${p.id}のTAB譜。${p.bars.map((bar) => bar.map((n) => `${n.string}弦${n.fret}`).join('、')).join('。')}">${lines.join('')}<path d="M20 ${y(1)}V${y(6)}"/>${out.join('')}</svg>`;
}
