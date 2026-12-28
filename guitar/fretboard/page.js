// コードの形とスケールのポジションを、同じ指板に描く
import { KEYS, SCALES, OPEN, FRETS, scaleNotes, positions, repeats } from './theory.js';
import { pluck } from './sound.js';
import { drawAll, scrollTogether } from './allnotes.js';
import { CHORDS, ZONES, chordNotes, formsOf } from './chords.js';

const $ = (id) => document.getElementById(id), STEP = 58, LEFT = 74, TOP = 26, GAP = 38;
const xOf = (fret) => (fret === 0 ? 40 : LEFT + (fret - 0.5) * STEP), yOf = (string) => TOP + (string - 1) * GAP;
const VIEWS = { chord: 'コードの形', scale: 'スケールのポジション' };
const LABELS = { finger: '指番号', degree: '度数', name: '音名' };
// view が chord のときは type と form、scale のときは position(0は全部)で場所を選ぶ。label は見るものごとに覚える
const state = { view: 'chord', key: 7, type: 'major', form: 0, scale: 'majorPentatonic', position: 0, label: { chord: 'finger', scale: 'name' }, zone: 'all', string: 'all' };

const saved = new URLSearchParams(location.hash.slice(1));
const wanted = KEYS.findIndex((names) => names.includes(saved.get('root')));
if (wanted >= 0) state.key = wanted;
if (saved.get('view') === 'scale') state.view = 'scale';
if (Object.hasOwn(CHORDS, saved.get('type') ?? '')) state.type = saved.get('type');
state.scale = Object.hasOwn(SCALES, saved.get('scale') ?? '') ? saved.get('scale') : CHORDS[state.type].scales[0] ?? '';
if (state.view === 'scale') state.scale ||= 'major';
const place = Number(saved.get('place'));
if (Number.isInteger(place) && place > 0) {
  if (state.view === 'chord') state.form = Math.min(place, formsOf(state.key, state.type).length) - 1;
  else state.position = Math.min(place, positions(state.key, state.scale).length);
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
  draw();
}));
KEYS.forEach((names, i) => $('keys').append(radio('key', i, names.join(' / '), i === state.key, () => { state.key = i; state.form = 0; draw(); list(); })));
for (const [id, c] of Object.entries(CHORDS)) {
  let group = [...$('type').children].find((g) => g.label === c.group);
  if (!group) { group = document.createElement('optgroup'); group.label = c.group; $('type').append(group); }
  group.append(new Option(`${c.name}${c.suffix ? `（${c.suffix}）` : ''}`, id));
}
const pickType = (id, form) => { state.type = id; state.form = form; state.scale = CHORDS[id].scales[0] ?? ''; state.position = 0; $('type').value = id; };
$('type').onchange = () => { pickType($('type').value, 0); draw(); mark(); };
$('type').value = state.type;
$('scale').onchange = () => { state.scale = $('scale').value; state.position = 0; draw(); };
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
  const rest = {};
  for (const id of Object.keys(SCALES)) if (!fit?.includes(id)) (rest[SCALES[id].group] ??= []).push(id);
  $('scale').replaceChildren(...(fit?.length ? [group('このコードに合う', fit)] : []), ...(fit ? [new Option('重ねない', '')] : []),
    ...Object.entries(rest).map(([label, ids]) => group(label, ids)));
  $('scale').value = state.scale;
}

/** 指板に描くもの: 丸の種類、文字、目立たせる範囲、見出し */
function chordView(scale) {
  const notes = chordNotes(state.key, state.type), forms = formsOf(state.key, state.type), form = forms[state.form];
  const used = form.frets.filter((f) => f > 0), from = Math.max(0, Math.min(...(form.frets.includes(0) ? [0] : used)) - 1), to = Math.min(FRETS, Math.max(...used) + 1);
  return {
    notes, from, to, focus: from, place: state.form,
    title: `${nameOf(state.type)}　${where(form)}（${ZONES[form.zone].name}）`,
    about: state.scale ? `重ねているスケール: ${scale[0].name} ${SCALES[state.scale].name}` : 'コードの音だけを出しています。',
    places: forms.map((f) => `${ZONES[f.zone].name}: ${where(f)}`),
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
function scaleView(scale) {
  const all = positions(state.key, state.scale), chosen = all[state.position - 1];
  const inside = new Set(chosen ? repeats(chosen).flatMap((d) => chosen.spots.map((s) => `${s.string}-${s.fret + d}`)) : []);
  // 「全部」のときは1番の形で鳴らす
  const played = new Set((chosen ?? all[0]).spots.map((s) => `${s.string}-${s.fret}`));
  return {
    notes: scale, focus: chosen ? chosen.from : 0, place: state.position,
    title: `${scale[0].name} ${SCALES[state.scale].name}${chosen ? `　ポジション${state.position}` : ''}`,
    about: SCALES[state.scale].about,
    places: ['全部', ...all.map((p, i) => `${i + 1}（${p.from}〜${p.to}フレット）`)],
    dot(s, f, pitch) {
      const n = scale.find((a) => a.pitch === pitch), spot = `${s}-${f}`;
      return n && { n, tags: played.has(spot) ? ' data-shape' : '', kind: `${n === scale[0] ? 'root' : 'tone'}${chosen && !inside.has(spot) ? ' faint' : ''}`, text: n[state.label.scale] };
    },
  };
}

function draw() {
  stop();
  const scale = state.scale ? scaleNotes(state.key, state.scale) : [], chord = state.view === 'chord', v = chord ? chordView(scale) : scaleView(scale);
  for (const e of document.querySelectorAll('.scale [data-view]')) e.hidden = e.dataset.view !== state.view;
  scaleOptions(chord ? CHORDS[state.type].scales : null);
  $('label').replaceChildren(...Object.entries(LABELS).filter(([id]) => chord || id !== 'finger').map(([id, text]) => new Option(text, id)));
  $('label').value = state.label[state.view];
  $('places').replaceChildren($('places').firstElementChild, ...v.places.map((text, i) => radio('place', i, text, i === v.place, () => {
    if (chord) state.form = i; else state.position = i;
    draw(); mark(); $('places').querySelector(':checked').focus();
  })));
  $('title').textContent = v.title;
  $('about').textContent = v.about;
  $('notes').tBodies[0].innerHTML = [['音名', 'name'], ['度数', 'degree']].map(([t, k]) => `<tr><th scope="row">${t}</th>${v.notes.map((n) => `<td>${n[k]}</td>`).join('')}</tr>`).join('');

  const w = LEFT + FRETS * STEP + 14, h = TOP + 5 * GAP + 52, p = [], left = v.focus === 0 ? 20 : LEFT + (v.focus - 1) * STEP;
  if (chord) p.push(`<rect class="near" x="${left}" y="4" width="${LEFT + v.to * STEP - left}" height="${yOf(6) + 18}" rx="6"/>`);
  for (const f of [3, 5, 7, 9, 15, 17, 19, 21]) p.push(`<circle class="inlay" cx="${xOf(f)}" cy="${yOf(3.5)}" r="8"/>`);
  p.push(`<circle class="inlay" cx="${xOf(12)}" cy="${yOf(2.5)}" r="8"/><circle class="inlay" cx="${xOf(12)}" cy="${yOf(4.5)}" r="8"/>`);
  for (let f = 0; f <= FRETS; f++) p.push(`<path class="${f ? 'fret' : 'nut'}" d="M${LEFT + f * STEP} ${yOf(1)}V${yOf(6)}"/><text class="no" x="${xOf(f)}" y="${yOf(6) + 38}">${f}</text>`);
  for (let s = 1; s <= 6; s++) p.push(`<path class="string" stroke-width="${0.8 + s * 0.35}" d="M${LEFT} ${yOf(s)}H${LEFT + FRETS * STEP}"/><text class="no" x="10" y="${yOf(s)}">${s}</text>`);
  for (let s = 1; s <= 6; s++) for (let f = 0; f <= FRETS; f++) {
    const d = v.dot(s, f, (OPEN[s - 1] + f) % 12);
    if (d) p.push(`<g class="dot ${d.kind}" data-midi="${OPEN[s - 1] + f}" data-spot="${s}-${f}"${d.tags}><title>${s}弦 ${f}フレット: ${d.n.name}（${d.n.degree}）</title><circle cx="${xOf(f)}" cy="${yOf(s)}" r="${d.small ? 12 : 16}"/><text x="${xOf(f)}" y="${yOf(s)}">${d.text}</text></g>`);
  }
  $('board').innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${v.title}の指板図">${p.join('')}</svg>`;
  drawAll($('all'), v.notes);
  $('board').scrollLeft = v.focus === 0 ? 0 : (left - 30) * $('board').firstElementChild.getBoundingClientRect().width / w;

  const q = new URLSearchParams({ view: state.view, root: v.notes[0].name });
  if (chord) q.set('type', state.type);
  if (state.scale) q.set('scale', state.scale);
  q.set('place', chord ? state.form + 1 : state.position);
  history.replaceState(null, '', `#${q}`);
}

/** 小さな押さえ方の図。縦がフレット、左が6弦 */
function diagram(f) {
  const used = f.frets.filter((n) => n > 0), max = Math.max(...used), base = max <= 4 ? 1 : Math.min(...used), rows = Math.max(4, max - base + 1);
  const x = (string) => 30 + (6 - string) * 15, y = (fret) => 20 + (fret - base + 0.5) * 18, p = [];
  for (let s = 1; s <= 6; s++) p.push(`<path d="M${x(s)} 20V${20 + rows * 18}"/>`);
  for (let r = 0; r <= rows; r++) p.push(`<path${r === 0 && base === 1 ? ' class="nut"' : ''} d="M30 ${20 + r * 18}H105"/>`);
  if (base > 1) p.push(`<text class="no" x="10" y="${y(base)}">${base}</text>`);
  // 同じ指で同じフレットを2本以上押さえる所は、線でつなぐ
  for (const finger of [1, 2, 3, 4]) {
    const on = [1, 2, 3, 4, 5, 6].filter((s) => f.fingers[s - 1] === finger);
    if (on.length > 1) p.push(`<path class="barre" d="M${x(on.at(-1))} ${y(f.frets[on[0] - 1])}H${x(on[0])}"/>`);
  }
  f.frets.forEach((fret, i) => {
    const s = i + 1;
    if (fret === null) p.push(`<text class="no" x="${x(s)}" y="10">×</text>`);
    else if (fret === 0) p.push(`<circle class="open${s === f.string ? ' root' : ''}" cx="${x(s)}" cy="10" r="4"/>`);
    else p.push(`<circle${s === f.string ? ' class="home"' : ''} cx="${x(s)}" cy="${y(fret)}" r="7.5"/><text${s === f.string ? ' class="home"' : ''} x="${x(s)}" y="${y(fret)}">${f.fingers[i]}</text>`);
  });
  return `<svg viewBox="0 0 114 ${24 + rows * 18}" aria-hidden="true">${p.join('')}</svg>`;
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

// ---- 鳴らす ----
let timers = [];
const dots = (attr) => [...$('board').querySelectorAll(`[data-${attr}]`)].sort((a, b) => a.dataset.midi - b.dataset.midi);
const light = (on) => { $('board').querySelectorAll('.now').forEach((d) => d.classList.remove('now')); on.forEach((d) => d.classList.add('now')); };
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
