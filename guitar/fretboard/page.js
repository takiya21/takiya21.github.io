// コードの形とスケールのポジションを、同じ指板に描く
import { KEYS, SCALES, OPEN, FRETS, scaleNotes, keyChords, spell, roman, positions, repeats } from './theory.js';
import { pluck } from './sound.js';
import { drawAll, scrollTogether } from './allnotes.js';
import { PHRASES, phrasePlaces, firstPlace, phraseOf, tab } from './phrases.js';
import { PROGRESSIONS, chordsOf, createBacking } from './backing.js';
import { LICKS, lickOf, lickTab } from './licks.js';
import { CHORDS, ZONES, chordNotes, formsOf } from './chords.js';

const $ = (id) => document.getElementById(id), STEP = 58, LEFT = 74, TOP = 26, GAP = 38;
const xOf = (fret) => (fret === 0 ? 40 : LEFT + (fret - 0.5) * STEP), yOf = (string) => TOP + (string - 1) * GAP;
const TRIAD_OF = { '': 'major', m: 'minor', dim: 'dim', aug: 'aug' };
const PLACE = { chord: 'form', scale: 'position', phrase: 'high', jam: 'position' };
const VIEWS = { chord: 'コードの形', scale: 'スケールのポジション', phrase: '練習フレーズ', jam: 'アドリブ練習' };
const LABELS = { finger: '指番号', degree: '度数', name: '音名' };
// view が chord のときは type と form、scale のときは position(0は全部)で場所を選び、phrase のときは phrase(何番目か)と high(低い方か高い方か)で選ぶ。jam のときは伴奏の進行 prog と、いまの小節 bar と、お手本の lick を持つ。chord(0は重ねない)でそのキーの何番目のコードを重ねるかを選ぶ。label は見るものごとに覚える
const state = { view: 'chord', key: 7, type: 'major', form: 0, scale: 'majorPentatonic', position: 0, chord: 0, phrase: 0, high: 0, prog: 'minorTwo', bar: 0, lick: 'root', label: { chord: 'finger', scale: 'name', phrase: 'finger', jam: 'name' }, zone: 'all', string: 'all' };

// コードの形を見ているときのキー。ルートを選ぶとそのルートになり、「キーのコード」で動かす間は変わらない
const home = { key: 7, mode: 'major' };
// 「キーのコード」で動かし始めたときの形。その近くの形を選び続けて、手の場所が離れていかないようにする
let anchor = null;

const saved = new URLSearchParams(location.hash.slice(1));
const wanted = KEYS.findIndex((names) => names.includes(saved.get('root')));
if (wanted >= 0) state.key = wanted;
if (Object.hasOwn(VIEWS, saved.get('view') ?? '')) state.view = saved.get('view');
state.high = firstPlace(state.key);
const wantedPhrase = Number(saved.get('phrase'));
if (Number.isInteger(wantedPhrase) && PHRASES[wantedPhrase - 1]) state.phrase = wantedPhrase - 1;
if (Object.hasOwn(CHORDS, saved.get('type') ?? '')) state.type = saved.get('type');
state.scale = Object.hasOwn(SCALES, saved.get('scale') ?? '') ? saved.get('scale') : CHORDS[state.type].scales[0] ?? '';
if (state.view === 'scale') state.scale ||= 'major';
if (Object.hasOwn(PROGRESSIONS, saved.get('prog') ?? '')) state.prog = saved.get('prog');
if (Object.hasOwn(LICKS, saved.get('lick') ?? '')) state.lick = saved.get('lick');
if (state.view === 'jam') fitJam();
rekey();
const [homeRoot, homeMode] = (saved.get('in') ?? '').split('.'), homeKey = KEYS.findIndex((names) => names.includes(homeRoot));
if (homeKey >= 0 && ['major', 'minor'].includes(homeMode)) { Object.assign(home, { key: homeKey, mode: homeMode }); if (!inHome()) rekey(); }
const over = Number(saved.get('chord'));
if (Number.isInteger(over) && over > 0 && over <= 7) state.chord = over;
const place = Number(saved.get('place'));
if (Number.isInteger(place) && place > 0) {
  if (state.view === 'chord') state.form = Math.min(place, formsOf(state.key, state.type).length) - 1;
  else if (state.view === 'phrase') state.high = Math.min(place, phrasePlaces(state.key).length) - 1;
  else state.position = Math.min(place, positions(state.key, state.scale).length);
}

/** 伴奏に合うスケールにし、場所を1つにしぼる */
function fitJam() {
  const { scales } = PROGRESSIONS[state.prog];
  if (!scales.includes(state.scale)) { state.scale = scales[0]; state.position = 1; }
  state.position ||= 1;
}

/** 今のコードのルートを、そのままキーにする */
function rekey() {
  Object.assign(home, { key: state.key, mode: CHORDS[state.type].degrees.split(' ').includes('b3') ? 'minor' : 'major' });
}
/** 今のコードのルートが、キーの何番目の音か(なければ -1) */
function homeAt() { return scaleNotes(home.key, home.mode).findIndex((n) => n.pitch === state.key); }
/** 今のコードが、キーのコードか。3度のないコードはルートだけで決める */
function inHome() {
  const at = homeAt(), degrees = CHORDS[state.type].degrees.split(' '), third = degrees.find((d) => d === '3' || d === 'b3');
  if (at < 0 || !third) return at >= 0;
  const fifth = degrees.find((d) => /^[#b]?5$/.test(d));
  return TRIAD_OF[keyChords(home.key, home.mode)[at].suffix] === { '3 5': 'major', 'b3 5': 'minor', 'b3 b5': 'dim', '3 #5': 'aug' }[`${third} ${fifth}`];
}

const radio = (name, value, text, on, pick) => {
  const label = document.createElement('label'), input = document.createElement('input'), span = document.createElement('span');
  Object.assign(input, { type: 'radio', name, value, checked: on });
  input.onchange = pick;
  span.textContent = text;
  label.append(input, span);
  return label;
};
const spot = (f) => (f.open ? `開放の形 ${f.frets.map((n) => n ?? 'x').reverse().join('')}` : f.root ? `${f.root}フレット` : '0フレット（開放）');
const where = (f) => `${f.string}弦ルート ${spot(f)}`;
const nameOf = (id) => chordNotes(state.key, id)[0].name + CHORDS[id].suffix;

for (const [id, text] of Object.entries(VIEWS)) $('view').append(radio('view', id, text, id === state.view, () => {
  state.view = id;
  if (id === 'scale') state.scale ||= 'major';
  if (id === 'jam') { state.bar = 0; fitJam(); } else backing.stop();
  draw();
}));
KEYS.forEach((names, i) => $('keys').append(radio('key', i, names.join(' / '), i === state.key, () => { state.key = i; state.form = 0; state.high = firstPlace(i); anchor = null; rekey(); draw(); list(); })));
for (const [id, c] of Object.entries(CHORDS)) {
  let group = [...$('type').children].find((g) => g.label === c.group);
  if (!group) { group = document.createElement('optgroup'); group.label = c.group; $('type').append(group); }
  group.append(new Option(`${c.name}${c.suffix ? `（${c.suffix}）` : ''}`, id));
}
const pickType = (id, form) => { state.type = id; state.form = form; state.scale = CHORDS[id].scales[0] ?? ''; state.position = 0; $('type').value = id; anchor = null; if (!inHome()) rekey(); };
$('type').onchange = () => { pickType($('type').value, 0); draw(); mark(); };
$('type').value = state.type;
$('scale').onchange = () => { state.scale = $('scale').value; state.position = state.view === 'jam' ? 1 : 0; draw(); };
$('places').onchange = () => { anchor = null; state[PLACE[state.view]] = Number($('places').value); draw(); mark(); };
$('label').onchange = () => { state.label[state.view] = $('label').value; draw(); };
for (const [id, text] of [['all', '全部'], ...Object.entries(ZONES).map(([k, z]) => [k, z.name])]) $('zones').append(radio('zone', id, text, id === 'all', () => { state.zone = id; list(); }));
for (const [id, text] of [['all', '両方'], ['6', '6弦'], ['5', '5弦']]) $('strings').append(radio('string', id, text, id === 'all', () => { state.string = id; list(); }));

/** スケールの選択肢。コードを見ているときは、合うものを先に並べる */
function scaleOptions(fit) {
  const group = (label, ids) => {
    const g = document.createElement('optgroup');
    g.label = label;
    g.append(...ids.map((id) => new Option(SCALES[id].name, id)));
    return g;
  };
  if (state.view === 'jam') {
    $('scale').replaceChildren(group('この伴奏に合う', PROGRESSIONS[state.prog].scales));
    $('scale').value = state.scale;
    return;
  }
  const rest = {};
  for (const id of Object.keys(SCALES)) if (!fit?.includes(id)) (rest[SCALES[id].group] ??= []).push(id);
  $('scale').replaceChildren(...(fit?.length ? [group('このコードに合う', fit)] : []), ...(fit ? [new Option('重ねない', '')] : []),
    ...Object.entries(rest).map(([label, ids]) => group(label, ids)));
  $('scale').value = state.scale;
}

/** コードのルートの名前。キーの中での書き方に合わせる(DbのキーのⅣは、F#でなくGb) */
function rootName() { return scaleNotes(home.key, home.mode)[homeAt()].name; }

/** 指板に描くもの: 丸の種類、文字、目立たせる範囲、見出し */
function chordView(scale) {
  const at = homeAt(), notes = spell(rootName(), CHORDS[state.type].degrees), forms = formsOf(state.key, state.type), form = forms[state.form];
  const used = form.frets.filter((f) => f > 0), from = Math.max(0, Math.min(...(form.frets.includes(0) ? [0] : used)) - 1), to = Math.min(FRETS, Math.max(...used) + 1);
  return {
    notes, from, to, place: state.form,
    name: notes[0].name + CHORDS[state.type].suffix,
    chordLabel: `${scaleNotes(home.key, home.mode)[0].name}${SCALES[home.mode].name}キーのコード`,
    chordText: `${roman(scaleNotes(home.key, home.mode)[at].degree)}${CHORDS[state.type].suffix}: ${notes[0].name}${CHORDS[state.type].suffix}（${notes.map((n) => n.name).join(' ')}）`,
    where: `${where(form)}（${ZONES[form.zone].name}）`,
    places: forms.map((f) => `${ZONES[f.zone].name}: ${where(f)}`.replace('ルート 開放の形', ' 開放').replace('（開放）', '')),
    dot(s, f, pitch) {
      const tone = notes.find((n) => n.pitch === pitch), n = tone ?? scale.find((a) => a.pitch === pitch);
      if (!n) return null;
      const shape = form.frets[s - 1] === f, near = f >= from && f <= to, root = n === notes[0];
      return {
        n, small: !shape, tags: `${shape ? ' data-shape' : ''}${near ? ' data-near' : ''}`,
        kind: shape ? (root ? 'root' : 'tone') : `${tone ? 'same' : 'passing'}${root ? ' home' : ''}${near ? '' : ' faint'}`,
        text: state.label.chord === 'finger' ? (shape ? form.fingers[s - 1] : '') : n[state.label.chord],
      };
    },
  };
}
function scaleView(scale, sounding = null) {
  const all = positions(state.key, state.scale), chosen = all[state.position - 1];
  const inside = new Set(chosen ? repeats(chosen).flatMap((d) => chosen.spots.map((s) => `${s.string}-${s.fret + d}`)) : []);
  const within = (f) => !chosen || repeats(chosen).some((d) => f >= chosen.from + d && f <= chosen.to + d);
  const over = sounding ?? keyChords(state.key, state.scale)[state.chord - 1];
  // コードを重ねたときの色は、コードの形と同じ: 黄色はコードのルート、青はコードの音
  const kindOf = (n, tone) => {
    if (!over) return n === scale[0] ? 'root' : 'tone';
    if (tone === over.notes[0]) return n ? 'root' : 'same home';
    return `${!n ? 'same' : tone ? 'tone' : 'passing'}`;
  };
  // 「全部」のときは1番の形で鳴らす
  const played = new Set((chosen ?? all[0]).spots.map((s) => `${s.string}-${s.fret}`));
  return {
    notes: scale, from: chosen ? chosen.from : 0, to: chosen ? chosen.to : 0, place: state.position,
    over, chordLabel: 'このキーのコード',
    chordText: over ? `${over.numeral}: ${over.name}（${over.notes.map((n) => n.name).join(' ')}）` : '重ねない',
    name: `${scale[0].name} ${SCALES[state.scale].name}`, where: chosen ? `ポジション${state.position}（${chosen.from}〜${chosen.to}フレット）` : '全部の場所',
    places: ['全部', ...all.map((p, i) => `${i + 1}（${p.from}〜${p.to}フレット）`)],
    dot(s, f, pitch) {
      const n = scale.find((a) => a.pitch === pitch), tone = over?.notes.find((a) => a.pitch === pitch), spot = `${s}-${f}`;
      if (!n && !tone) return null;
      const near = n ? !chosen || inside.has(spot) : within(f);
      return { n: n ?? tone, small: !n, tags: played.has(spot) ? ' data-shape' : '', kind: `${kindOf(n, tone)}${near ? '' : ' faint'}`, text: (n ?? tone)[state.label[state.view]] };
    },
  };
}
/** 練習フレーズ。ポジション1の中だけを描き、フレーズで弾く音を目立たせる */
function phraseView() {
  const roots = phrasePlaces(state.key), root = roots[state.high], p = phraseOf(state.phrase, state.key, root), all = p.bars.flat();
  const notes = scaleNotes(state.key, 'minorPentatonic'), used = new Map(all.map((n) => [`${n.string}-${n.fret}`, n]));
  return {
    p, notes, from: root, to: Math.max(root + 3, ...all.map((n) => n.fret)), place: state.high,
    name: `${notes[0].name} マイナーペンタトニック`, where: `${p.id}（${root}フレットから）`, kind: p.id, chordLabel: '', chordText: '',
    places: roots.map((r) => `${r}フレットから${r ? '' : '（開放）'}`),
    dot(s, f, pitch) {
      const n = notes.find((a) => a.pitch === pitch), hit = used.get(`${s}-${f}`);
      if (!n || (!hit && (f < root || f > root + 3))) return null;
      return { n, small: !hit, tags: hit ? ' data-shape' : '', kind: hit ? (n === notes[0] ? 'root' : 'tone') : `passing${n === notes[0] ? ' home' : ''}`, text: state.label.phrase === 'finger' ? hit?.finger ?? '' : n[state.label.phrase] };
    },
  };
}
/** アドリブ練習。スケールの上に、伴奏のいまの小節のコードを重ねる */
function jamView(scale) {
  const chords = chordsOf(state.prog, state.key, state.scale), at = state.bar % chords.length, v = scaleView(scale, chords[at]);
  return { ...v, chords, at, chordLabel: `いまのコード（次は ${chords[(at + 1) % chords.length].name}）` };
}

function draw() {
  stop();
  const chord = state.view === 'chord', phrase = state.view === 'phrase', jam = state.view === 'jam', scale = !state.scale ? [] : chord ? spell(rootName(), SCALES[state.scale].degrees) : scaleNotes(state.key, state.scale), v = chord ? chordView(scale) : phrase ? phraseView() : jam ? jamView(scale) : scaleView(scale);
  for (const e of document.querySelectorAll('.scale [data-view]')) e.hidden = !e.dataset.view.split(' ').includes(state.view);
  scaleOptions(chord ? CHORDS[state.type].scales : null);
  $('label').replaceChildren(...Object.entries(LABELS).filter(([id]) => chord || phrase || id !== 'finger').map(([id, text]) => new Option(text, id)));
  $('label').value = state.label[state.view];
  $('places').replaceChildren(...v.places.map((text, i) => new Option(text, i)));
  $('places').value = v.place;
  $('name').textContent = v.name;
  $('where').textContent = v.where;
  $('about').textContent = state.view === 'scale' ? SCALES[state.scale].about : '';
  $('now-place').textContent = v.places[v.place];
  $('now-kind').textContent = chord ? v.name : phrase ? v.kind : jam ? PROGRESSIONS[state.prog].name : SCALES[state.scale].name;
  $('now-kind').previousElementSibling.textContent = chord ? 'コード' : phrase ? 'フレーズ' : jam ? '伴奏' : 'スケール';
  for (const e of document.querySelectorAll('[data-over]')) e.hidden = (e.dataset.over === 'on') !== Boolean(v.over);
  $('now-key').textContent = KEYS[state.key].join(' / ');
  $('notes').tBodies[0].innerHTML = [['音名', 'name'], ['度数', 'degree']].map(([t, k]) => `<tr><th scope="row">${t}</th>${v.notes.map((n) => `<td>${n[k]}</td>`).join('')}</tr>`).join('');
  drawAll($('all'), v.notes);
  if (phrase) showPhrase(v.p);
  if (jam) showBars(v);
  drawBoard(v);

  const q = new URLSearchParams({ view: state.view, root: KEYS[state.key].includes(v.notes[0].name) ? v.notes[0].name : KEYS[state.key][0] });
  if (chord) { q.set('type', state.type); q.set('in', `${KEYS[home.key][0]}.${home.mode}`); }
  if (phrase) q.set('phrase', state.phrase + 1); else if (state.scale) q.set('scale', state.scale);
  if (jam) { q.set('prog', state.prog); q.set('lick', state.lick); }
  if (state.view === 'scale' && state.chord) q.set('chord', state.chord);
  q.set('place', chord ? state.form + 1 : phrase ? state.high + 1 : state.position);
  history.replaceState(null, '', `#${q}`);
}

/** 指板と、重ねているコードの名前。伴奏の小節が替わるときは、ここだけを描き直す */
function drawBoard(v) {
  $('now-chord').textContent = v.chordText;
  $('now-chord').previousElementSibling.textContent = v.chordLabel;
  const w = LEFT + FRETS * STEP + 14, h = TOP + 5 * GAP + 52, p = [], left = v.from === 0 ? 20 : LEFT + (v.from - 1) * STEP, right = LEFT + v.to * STEP;
  if (state.view === 'chord') p.push(`<rect class="near" x="${left}" y="4" width="${right - left}" height="${yOf(6) + 18}" rx="6"/>`);
  for (const f of [3, 5, 7, 9, 15, 17, 19, 21]) p.push(`<circle class="inlay" cx="${xOf(f)}" cy="${yOf(3.5)}" r="8"/>`);
  p.push(`<circle class="inlay" cx="${xOf(12)}" cy="${yOf(2.5)}" r="8"/><circle class="inlay" cx="${xOf(12)}" cy="${yOf(4.5)}" r="8"/>`);
  for (let f = 0; f <= FRETS; f++) p.push(`<path class="${f ? 'fret' : 'nut'}" d="M${LEFT + f * STEP} ${yOf(1)}V${yOf(6)}"/><text class="no" x="${xOf(f)}" y="${yOf(6) + 38}">${f}</text>`);
  for (let s = 1; s <= 6; s++) p.push(`<path class="string" stroke-width="${0.8 + s * 0.35}" d="M${LEFT} ${yOf(s)}H${LEFT + FRETS * STEP}"/><text class="no" x="10" y="${yOf(s)}">${s}</text>`);
  for (let s = 1; s <= 6; s++) for (let f = 0; f <= FRETS; f++) {
    const d = v.dot(s, f, (OPEN[s - 1] + f) % 12);
    if (d) p.push(`<g class="dot ${d.kind}" data-midi="${OPEN[s - 1] + f}" data-spot="${s}-${f}"${d.tags}><title>${s}弦 ${f}フレット: ${d.n.name}（${d.n.degree}）</title><circle cx="${xOf(f)}" cy="${yOf(s)}" r="${d.small ? 12 : 16}"/><text x="${xOf(f)}" y="${yOf(s)}">${d.text}</text></g>`);
  }
  $('board').innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${v.name} ${v.where}の指板図">${p.join('')}</svg>`;
  // 選んだ場所が見えていないときだけ、指板を横に動かす
  const box = $('board'), zoom = box.firstElementChild.getBoundingClientRect().width / w;
  if (left * zoom < box.scrollLeft || right * zoom + 16 > box.scrollLeft + box.clientWidth) box.scrollLeft = (left - 30) * zoom;
}

// ---- 指板の下の、前後へ移るボタン ----
const KINDS = { chord: Object.keys(CHORDS), scale: Object.keys(SCALES) };
const turn = (n, by, size) => (n + by + size) % size;

/** ルートを1つ動かす。コードのときは、今と同じ弦のいちばん近い場所を選ぶ */
function stepKey(by) {
  const now = formsOf(state.key, state.type)[state.form];
  state.key = turn(state.key, by, KEYS.length);
  state.high = firstPlace(state.key);
  anchor = null; rekey();
  nearest(now);
}
function nearest(now) {
  const far = (f) => (f.string === now.string ? 0 : 100) + Math.abs(f.root - now.root) + (f.open === now.open ? 0 : 0.5);
  const forms = formsOf(state.key, state.type);
  state.form = forms.indexOf([...forms].sort((a, b) => far(a) - far(b))[0]);
}
/** コード(スケール)を1つ動かす。端を越えたら、となりのルートへ移る */
function stepKind(by) {
  if (state.view === 'jam') {
    const ids = Object.keys(PROGRESSIONS), at = ids.indexOf(state.prog), next = turn(at, by, ids.length);
    if (at + by !== next) stepKey(by);
    pickProg(ids[next]);
    return;
  }
  if (state.view === 'phrase') {
    const next = turn(state.phrase, by, PHRASES.length);
    if (state.phrase + by !== next) stepKey(by);
    state.phrase = next;
    return;
  }
  const chord = state.view === 'chord', ids = KINDS[state.view], at = ids.indexOf(chord ? state.type : state.scale), next = turn(at, by, ids.length);
  const now = formsOf(state.key, state.type)[state.form];
  const cross = at + by !== next;
  if (cross) state.key = turn(state.key, by, KEYS.length);
  if (chord) pickType(ids[next], 0);
  if (cross) rekey();
  if (chord) nearest(now); else { state.scale = ids[next]; state.position = 0; }
}
/** 場所を1つ動かす。端を越えたら、となりのコード(スケール)の最初か最後の場所へ移る */
function stepPlace(by) {
  const chord = state.view === 'chord', field = PLACE[state.view];
  const size = () => (state.view === 'phrase' ? phrasePlaces(state.key).length : chord ? formsOf(state.key, state.type).length : positions(state.key, state.scale).length + 1);
  const next = state[field] + by;
  anchor = null;
  if (next >= 0 && next < size()) { state[field] = next; return; }
  stepKind(by);
  state[field] = by > 0 ? 0 : size() - 1;
}
/** キーのコードを1つ動かす。スケールのときは重ねるコードだけが変わる(0は重ねない)。
 *  コードの形のときは、動かし始めた場所にいちばん近い形へ移る。セブンスを見ていたら、次もセブンスにする */
const SEVENTHS = { '4,7,11': 'major7', '3,7,10': 'minor7', '4,7,10': 'seven', '3,6,10': 'halfDim' };
function stepChord(by) {
  if (state.view === 'scale') { state.chord = turn(state.chord, by, 8); return; }
  if (state.view === 'jam') { pickBar(turn(state.bar, by, PROGRESSIONS[state.prog].bars.length)); return; }
  const start = anchor ?? formsOf(state.key, state.type)[state.form], seventh = Object.values(SEVENTHS).includes(state.type);
  const base = scaleNotes(home.key, home.mode), at = turn(homeAt(), by, 7), root = base[at];
  const id = seventh ? SEVENTHS[[2, 4, 6].map((n) => (base[(at + n) % 7].pitch - root.pitch + 12) % 12).join()] : TRIAD_OF[keyChords(home.key, home.mode)[at].suffix];
  state.key = root.pitch;
  pickType(id, 0);
  // 重ねるスケールは、キーの音だけでできているものにする
  state.scale = CHORDS[id].scales.find((s) => scaleNotes(state.key, s).every((n) => base.some((b) => b.pitch === n.pitch))) ?? state.scale;
  anchor = start;
  const forms = formsOf(state.key, id), far = (f) => Math.abs(f.root - start.root) * 10 + (f.string === start.string ? 0 : 2) + (f.open === start.open ? 0 : 1) + (String(f.frets) === String(start.frets) ? 0 : 0.5);
  state.form = forms.indexOf([...forms].sort((a, b) => far(a) - far(b))[0]);
}
$('steps').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const key = state.key;
  ({ place: stepPlace, kind: stepKind, key: stepKey, chord: stepChord })[b.dataset.step](Number(b.dataset.by));
  for (const input of $('keys').querySelectorAll('input')) input.checked = Number(input.value) === state.key;
  draw();
  if (state.key !== key) list(); else mark();
};

/** 小さな押さえ方の図。指板と同じ向きで、上が1弦、右がハイフレット */
function diagram(f) {
  const used = f.frets.filter((n) => n > 0), max = Math.max(...used), base = max <= 4 ? 1 : Math.min(...used), count = Math.max(4, max - base + 1);
  const LEFT = 20, W = 27, H = 15, x = (fret) => LEFT + (fret - base + 0.5) * W, y = (string) => 10 + (string - 1) * H, p = [];
  for (let s = 1; s <= 6; s++) p.push(`<path d="M${LEFT} ${y(s)}H${LEFT + count * W}"/>`);
  for (let i = 0; i <= count; i++) p.push(`<path${i === 0 && base === 1 ? ' class="nut"' : ''} d="M${LEFT + i * W} ${y(1)}V${y(6)}"/>`);
  for (let i = 0; i < count; i++) p.push(`<text class="no" x="${x(base + i)}" y="${y(6) + 17}">${base + i}</text>`);
  // 同じ指で同じフレットを2本以上押さえる所は、線でつなぐ
  for (const finger of [1, 2, 3, 4]) {
    const on = [1, 2, 3, 4, 5, 6].filter((s) => f.fingers[s - 1] === finger);
    if (on.length > 1) p.push(`<path class="barre" d="M${x(f.frets[on[0] - 1])} ${y(on[0])}V${y(on.at(-1))}"/>`);
  }
  f.frets.forEach((fret, i) => {
    const s = i + 1;
    if (fret === null) p.push(`<text class="no" x="8" y="${y(s)}">×</text>`);
    else if (fret === 0) p.push(`<circle class="open${s === f.string ? ' root' : ''}" cx="8" cy="${y(s)}" r="4"/>`);
    else p.push(`<circle${s === f.string ? ' class="home"' : ''} cx="${x(fret)}" cy="${y(s)}" r="7"/><text${s === f.string ? ' class="home"' : ''} x="${x(fret)}" y="${y(s)}">${f.fingers[i]}</text>`);
  });
  return `<svg viewBox="0 0 ${LEFT + count * W + 4} ${y(6) + 26}" aria-hidden="true">${p.join('')}</svg>`;
}

function list() {
  $('listTitle').textContent = `${KEYS[state.key].join(' / ')} の全コード`;
  const parts = [];
  let group = '';
  for (const [id, c] of Object.entries(CHORDS)) {
    if (c.group !== group) { group = c.group; parts.push(`<h3 class="kind">${group}</h3>`); }
    const forms = formsOf(state.key, id).map((f, i) => ({ f, i })).filter(({ f }) => (state.zone === 'all' || f.zone === state.zone) && (state.string === 'all' || f.string === Number(state.string)));
    parts.push(`<section><h4>${nameOf(id)}<small>${c.name}</small></h4><div class="cards">${forms.map(({ f, i }) =>
      `<button type="button" data-type="${id}" data-form="${i}"><b>${ZONES[f.zone].name}</b> ${f.string}弦ルート<br>${spot(f)}${diagram(f)}</button>`).join('') || '<p>この範囲に、この弦をルートにした形はありません。</p>'}</div></section>`);
  }
  $('list').innerHTML = parts.join('');
  mark();
}
function mark() {
  for (const b of $('list').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.type === state.type && Number(b.dataset.form) === state.form);
}
$('list').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  pickType(b.dataset.type, Number(b.dataset.form));
  draw(); mark();
  $('title').scrollIntoView({ block: 'start' });
  strum();
};

// ---- 練習フレーズ ----
function showPhrase(p) {
  $('phraseTab').innerHTML = tab(p);
  $('phraseAim').textContent = `${p.id}: ${p.aim}`;
  $('phraseNext').textContent = p.next;
  const root = phrasePlaces(state.key)[state.high];
  $('phraseTitle').textContent = `${KEYS[state.key].join(' / ')} のフレーズ一覧`;
  $('phraseList').innerHTML = PHRASES.map((_, i) => { const one = phraseOf(i, state.key, root); return `<button type="button" data-phrase="${i}" aria-pressed="${i === state.phrase}"><b>${one.id}</b> ${one.aim}${tab(one)}</button>`; }).join('');
}
$('phraseList').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  state.phrase = Number(b.dataset.phrase);
  draw();
  $('title').scrollIntoView({ block: 'start' });
};
for (const bpm of [50, 60, 70, 80, 90, 100, 120]) $('tempo').append(new Option(bpm, bpm, bpm === 60, bpm === 60));

// ---- アドリブ練習 ----
const backing = createBacking({
  song: () => ({ chords: chordsOf(state.prog, state.key, state.scale), swing: PROGRESSIONS[state.prog].swing }),
  bpm: () => Number($('jamTempo').value), drums: () => $('jamDrums').checked,
  state(on) { $('jamPlay').textContent = on ? '■ 止める' : '▶ 伴奏を鳴らす'; if (!on) { $('jamBeat').textContent = ''; light([]); } },
  lick: (bar) => lickOf(state.lick, chordsOf(state.prog, state.key, state.scale), state.key, state.scale, state.position)[bar] ?? [],
  sing: () => $('jamSing').checked,
  note(bar, i, n) {
    light([$('board').querySelector(`[data-spot="${n.string}-${n.fret}"]`), $('lickTab').querySelector(`[data-n="${bar}-${i}"]`)].filter(Boolean));
  },
  show(bar, beat) {
    $('jamBeat').textContent = bar < 0 ? `はじまるまで ${4 - beat}` : '●'.repeat(beat + 1) + '○'.repeat(3 - beat);
    if (bar < 0 || beat || bar === state.bar || bar >= PROGRESSIONS[state.prog].bars.length) return;
    state.bar = bar;
    drawBoard(jamView(scaleNotes(state.key, state.scale)));
    // マスは作り直さず、印だけを移す(押している途中で消えないように)
    for (const b of $('jamBars').children) b.toggleAttribute('aria-current', Number(b.dataset.bar) === bar);
  },
});
function pickProg(id) { state.prog = id; fitJam(); pickBar(0); }
function pickBar(i) { state.bar = i; backing.jump(i); }
function showBars(v) {
  $('jamProg').value = state.prog;
  const bars = lickOf(state.lick, v.chords, state.key, state.scale, state.position);
  $('lickTab').innerHTML = state.lick === 'none' ? '' : bars.map((notes, i) => lickTab(notes, v.chords[i], i)).join('');
  $('lickTip').textContent = LICKS[state.lick].tip;
  $('jamTip').textContent = PROGRESSIONS[state.prog].tip;
  $('jamBars').innerHTML = v.chords.map((c, i) => `<button type="button" data-bar="${i}"${i === v.at ? ' aria-current="true"' : ''}><b>${c.name}</b><small>${c.numeral}</small></button>`).join('');
}
for (const [id, p] of Object.entries(PROGRESSIONS)) $('jamProg').append(new Option(p.name, id));
for (const [id, l] of Object.entries(LICKS)) $('licks').append(radio('lick', id, l.name, id === state.lick, () => { state.lick = id; draw(); }));
for (const bpm of [50, 60, 70, 80, 90, 100, 120, 140]) $('jamTempo').append(new Option(bpm, bpm, bpm === 70, bpm === 70));
$('jamProg').onchange = () => { pickProg($('jamProg').value); draw(); };
$('jamPlay').onclick = () => (backing.playing ? backing.stop() : backing.start(state.bar));
$('jamVolume').oninput = () => backing.volume(Number($('jamVolume').value) / 100);
$('jamBars').onclick = (e) => { const b = e.target.closest('button'); if (b) { pickBar(Number(b.dataset.bar)); draw(); } };

// ---- 鳴らす ----
let timers = [];
const dots = (attr) => [...$('board').querySelectorAll(`[data-${attr}]`)].sort((a, b) => a.dataset.midi - b.dataset.midi);
const light = (on) => { document.querySelectorAll('#board .now, #phraseTab .now, #lickTab .now').forEach((d) => d.classList.remove('now')); on.forEach((d) => d.classList.add('now')); };
function stop() { timers.forEach(clearTimeout); timers = []; light([]); }
function strum() {
  stop();
  const on = dots('shape');
  light(on); pluck(on.map((d) => Number(d.dataset.midi)), 0.03);
  timers.push(setTimeout(stop, 900));
}
function run(all, back = true) {
  stop();
  // 同じ高さの音が2か所にあるときは、形の中の方だけを鳴らす
  const seen = new Set(), low = Number(dots('shape')[0].dataset.midi);
  const up = all.sort((a, b) => a.dataset.midi - b.dataset.midi || ('shape' in b.dataset) - ('shape' in a.dataset))
    .filter((d) => d.dataset.midi >= low && !seen.has(d.dataset.midi) && seen.add(d.dataset.midi));
  const line = back ? [...up, ...up.slice(0, -1).reverse()] : up;
  line.forEach((d, i) => timers.push(setTimeout(() => { light([d]); pluck([Number(d.dataset.midi)]); }, i * 300)));
  timers.push(setTimeout(stop, line.length * 300 + 300));
}
$('strum').onclick = strum;
$('arpeggio').onclick = () => run(dots('shape'));
$('run').onclick = () => run(dots('near'));
$('phrasePlay').onclick = () => {
  stop();
  const all = phraseOf(state.phrase, state.key, phrasePlaces(state.key)[state.high]).bars.flat(), beat = 60000 / Number($('tempo').value);
  let at = 0;
  all.forEach((n, i) => {
    timers.push(setTimeout(() => {
      const mark = $('phraseTab').querySelector(`[data-i="${i}"]`), box = $('phraseTab'), at = mark.getBoundingClientRect(), edge = box.getBoundingClientRect();
      light([$('board').querySelector(`[data-spot="${n.string}-${n.fret}"]`), mark]);
      // 幅の狭い画面で、弾く音がTABの外にあるときは横に動かす
      if (at.right > edge.right - 8 || at.left < edge.left) box.scrollLeft += at.left - edge.left - 40;
      pluck([n.midi]);
    }, at));
    at += n.beats * beat;
  });
  timers.push(setTimeout(stop, at));
};
$('play').onclick = () => run(dots('shape'), false);
$('board').onclick = (e) => {
  const d = e.target.closest('.dot');
  if (!d) return;
  stop(); light([d]); pluck([Number(d.dataset.midi)]);
  timers.push(setTimeout(stop, 500));
};

scrollTogether($('board'), $('all'));
draw();
list();
