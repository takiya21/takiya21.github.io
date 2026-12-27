import { ANALYSIS_WIDTH, Detector, thresholds } from './detector.js';
import * as store from './store.js';

const $ = (id) => document.getElementById(id);
const video = $('video');
const TICK_MS = 80;

const state = {
  song: null, session: 0, captures: [],
  stream: null, frame: null, region: null,
  phase: 'idle', // idle / recording / paused
  detector: null, elapsedMs: 0, lastTick: 0, pending: 0,
};

const full = document.createElement('canvas');     // 保存する等倍の画像
const previous = document.createElement('canvas'); // 1つ前のコマ
const small = document.createElement('canvas');    // 判定用
const smallCtx = small.getContext('2d', { willReadFrequently: true });

// ---- 表示 ----
function setStatus(text) { $('status').textContent = text; }

const shownWarnings = new Map();
function warn(key, text) {
  const old = shownWarnings.get(key);
  if (old) { old.firstChild.textContent = text; return; }
  const p = document.createElement('p');
  const span = document.createElement('span');
  span.textContent = text;
  const close = document.createElement('button');
  close.textContent = '閉じる';
  close.onclick = () => { p.remove(); shownWarnings.delete(key); refresh(); };
  p.append(span, close);
  $('warnings').append(p);
  shownWarnings.set(key, p);
  refresh();
}

const clockText = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

function refresh() {
  const active = state.phase !== 'idle';
  const ready = !!(state.song && state.stream && state.region);
  $('songName').disabled = $('openSong').disabled = active || !folderReady();
  if (store.folder?.supported) {
    $('folderPick').disabled = $('folderAgain').disabled = active || state.pending > 0;
    $('folderPick').textContent = store.folder.name || !$('folderAgain').hidden ? '別のフォルダを選ぶ' : '保存先のフォルダを選ぶ';
    $('folderName').textContent = store.folder.name ? `保存先: ${store.folder.name}${state.song ? `/${state.song}` : ''}` : '';
  }
  document.querySelectorAll('[name=mode]').forEach((r) => { r.disabled = active; });
  $('share').disabled = !state.song || active;
  $('start').disabled = !ready || active;
  $('pause').disabled = !active;
  $('pause').textContent = state.phase === 'paused' ? '再開' : '一時停止';
  $('stop').disabled = !active;
  $('manual').disabled = !ready;
  $('hint').hidden = active;
  $('senseBox').hidden = mode() === 'scroll';
  document.title = (shownWarnings.size ? '⚠ ' : '')
    + ({ idle: '', recording: '● ', paused: '❚❚ ' })[state.phase] + 'TAB撮影';
  if (!active) {
    setStatus(!folderReady() ? '保存先のフォルダを選んでください' : !state.song ? '曲名を入力してください'
      : !state.stream ? `「${state.song}」: 動画のタブを共有してください`
        : !state.region ? 'TABの範囲を囲んでください'
          : '「開始」を押してから動画を再生してください');
  }
}

const mode = () => document.querySelector('[name=mode]:checked').value;

function drawList() {
  $('count').textContent = `${state.captures.length}枚`;
  const list = $('list');
  const wanted = new Set(state.captures.map((c) => c.file));
  for (const el of [...list.children]) if (!wanted.has(el.dataset.file)) el.remove();
  const have = new Set([...list.children].map((el) => el.dataset.file));
  for (const c of state.captures) {
    if (have.has(c.file)) continue;
    const fig = document.createElement('figure');
    fig.dataset.file = c.file;
    const link = Object.assign(document.createElement('a'), { target: '_blank', title: '等倍で開く' });
    const img = Object.assign(document.createElement('img'), { alt: c.file, loading: 'lazy', width: c.width, height: c.height });
    link.append(img);
    store.image(state.song, c.file).then((url) => { link.href = img.src = url; }, () => { img.alt = `${c.file}(画像が見つかりません)`; });
    const cap = document.createElement('figcaption');
    const label = document.createElement('span');
    const time = c.elapsedSec == null ? '' : ` ・ ${clockText(c.elapsedSec)}`;
    label.textContent = `${c.file}${time}${c.trigger === 'manual' ? ' ・ 手動' : ''}`;
    const del = document.createElement('button');
    del.textContent = '削除';
    del.onclick = () => askDelete(c.file);
    cap.append(label, del);
    fig.append(link, cap);
    list.append(fig);
  }
}

// ---- 保存先のフォルダ(サイト版だけ) ----
const folderReady = () => !store.folder || !!store.folder.name;

async function setupFolder() {
  $('folderBox').hidden = $('about').hidden = false;
  if (!store.folder.supported) {
    $('folderPick').disabled = true;
    warn('browser', 'このブラウザでは撮影できません。PCのChromeかEdgeで開いてください。');
    return;
  }
  const choose = (run) => async () => {
    try { await run(); } catch (e) { if (e.name !== 'AbortError') warn('folder', e.message); return; }
    $('folderAgain').hidden = true;
    // 曲を開いたままフォルダを変えると、別の場所に続きを書いてしまう
    Object.assign(state, { song: null, captures: [] });
    $('list').replaceChildren();
    drawList();
    refresh();
  };
  $('folderPick').onclick = choose(() => store.folder.pick());
  const last = await store.folder.last();
  if (last && !store.folder.name) {
    $('folderAgain').textContent = `前回のフォルダ「${last.name}」を使う`;
    $('folderAgain').hidden = false;
    $('folderAgain').onclick = choose(() => store.folder.use(last));
  }
  refresh();
}

// ---- 曲 ----
function useSong(data) {
  state.song = data.song;
  state.session = data.sessions;
  state.captures = data.captures;
  $('list').replaceChildren();
  drawList();
  refresh();
}

async function openSong(append) {
  const song = $('songName').value;
  try {
    useSong(await store.open(song, append));
  } catch (e) {
    if (e.code === 'exists') {
      $('existsText').textContent = `${e.message}。どうしますか？`;
      $('existsDialog').showModal();
    } else warn('song', e.message);
  }
}

$('songForm').onsubmit = (e) => { e.preventDefault(); openSong(false); };
$('existsAppend').onclick = () => { $('existsDialog').close(); openSong(true); };
$('existsRename').onclick = () => { $('existsDialog').close(); $('songName').select(); };
$('existsCancel').onclick = () => $('existsDialog').close();
document.querySelectorAll('[name=mode]').forEach((r) => { r.onchange = refresh; });

let deleting = null;
function askDelete(file) {
  deleting = file;
  $('deleteText').textContent = `${file} を削除しますか？ 元には戻せません。`;
  $('deleteDialog').showModal();
}
$('deleteNo').onclick = () => $('deleteDialog').close();
$('deleteYes').onclick = async () => {
  $('deleteDialog').close();
  try {
    await store.remove(state.song, deleting);
    state.captures = state.captures.filter((c) => c.file !== deleting);
    drawList();
  } catch (e) { warn('delete', e.message); }
};

// 撮った順に番号が付くよう、1枚ずつ送る
let queue = Promise.resolve();
function saveImage(canvas, trigger, shift) {
  const r = state.region;
  const { song, session } = state;
  const meta = {
    elapsedSec: Math.round(state.elapsedMs / 10) / 100,
    trigger, mode: mode(), session, region: r,
    shiftPx: shift == null ? null : Math.round((shift * r.w) / small.width),
  };
  const png = new Promise((ok) => canvas.toBlob(ok, 'image/png')); // この時点の絵が使われる
  state.pending++;
  queue = queue.then(async () => {
    try {
      const blob = await png;
      if (!blob) throw new Error('画像を作れませんでした');
      const saved = await store.add(song, blob, meta);
      if (state.song === song) { state.captures.push(saved); drawList(); }
    } catch (e) {
      warn('save', `${clockText(meta.elapsedSec)} の画像を保存できませんでした: ${e.message}`);
    } finally { state.pending--; if (state.phase === 'idle') refresh(); }
  });
}

// ---- 画面共有と範囲 ----
$('share').onclick = async () => {
  let stream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: { displaySurface: 'browser', cursor: 'never', frameRate: { ideal: 30 } },
      audio: false, selfBrowserSurface: 'exclude', surfaceSwitching: 'exclude',
    });
  } catch (e) {
    if (e.name !== 'NotAllowedError') warn('share', `画面共有を始められませんでした: ${e.message}`);
    return;
  }
  state.stream?.getTracks().forEach((t) => t.stop());
  state.stream = stream;
  const track = stream.getVideoTracks()[0];
  track.contentHint = 'detail';
  track.onended = () => {
    if (state.stream !== stream) return;
    if (state.phase !== 'idle') { stopRecording(); warn('ended', '画面共有が終わったため、撮影を止めました。'); }
    state.stream = null;
    clearRegion();
    $('stage').hidden = true;
    refresh();
  };
  state.frame = null;
  clearRegion();
  video.srcObject = stream;
  $('stage').hidden = false;
  await video.play();
  state.frame = { w: video.videoWidth, h: video.videoHeight };
  showSize();
  refresh();
};

video.addEventListener('resize', () => {
  const { videoWidth: w, videoHeight: h } = video;
  if (!state.frame || !w || (w === state.frame.w && h === state.frame.h)) return;
  state.frame = { w, h };
  if (state.region) {
    if (state.phase !== 'idle') stopRecording();
    clearRegion();
    warn('resize', '共有中のタブの大きさが変わりました。範囲がずれるため止めました。もう一度囲んでから開始してください。');
  }
  showSize();
  refresh();
});

function clearRegion() { state.region = null; $('region').hidden = true; }

function showSize() {
  const f = state.frame, r = state.region;
  $('size').textContent = !f ? '' : `受け取っている映像: ${f.w}×${f.h}` + (r ? ` ／ 保存する範囲: ${r.w}×${r.h}` : '');
}

let drag = null;
const pointIn = (e) => {
  const b = video.getBoundingClientRect();
  return {
    x: Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)) * video.videoWidth,
    y: Math.min(1, Math.max(0, (e.clientY - b.top) / b.height)) * video.videoHeight,
  };
};
function boxOf(a, b) {
  const x = Math.floor(Math.min(a.x, b.x)), y = Math.floor(Math.min(a.y, b.y));
  return { x, y, w: Math.ceil(Math.max(a.x, b.x)) - x, h: Math.ceil(Math.max(a.y, b.y)) - y };
}
function showRegion(r) {
  const el = $('region');
  el.hidden = false;
  const pct = (v, total) => `${(v / total) * 100}%`;
  Object.assign(el.style, {
    left: pct(r.x, video.videoWidth), top: pct(r.y, video.videoHeight),
    width: pct(r.w, video.videoWidth), height: pct(r.h, video.videoHeight),
  });
}
$('view').onpointerdown = (e) => {
  if (state.phase !== 'idle' || !video.videoWidth || e.button !== 0) return;
  e.preventDefault();
  drag = pointIn(e);
  try { $('view').setPointerCapture(e.pointerId); } catch { /* 範囲外に出ても続けるためだけのもの */ }
};
$('view').onpointermove = (e) => { if (drag) showRegion(boxOf(drag, pointIn(e))); };
$('view').onpointerup = (e) => {
  if (!drag) return;
  const r = boxOf(drag, pointIn(e));
  drag = null;
  if (r.w < 80 || r.h < 40) {
    if (state.region) showRegion(state.region); else $('region').hidden = true;
    if (r.w > 5 || r.h > 5) warn('small', '範囲が小さすぎます。TAB全体が入るように囲んでください。');
    return;
  }
  state.region = r;
  showRegion(r);
  showSize();
  refresh();
};
$('view').onpointercancel = () => { drag = null; if (!state.region) $('region').hidden = true; };

// ---- 撮影 ----
function grab() {
  const { x, y, w, h } = state.region;
  full.width = w; full.height = h; // 等倍。縮小しない
  full.getContext('2d').drawImage(video, x, y, w, h, 0, 0, w, h);
}

function applySensitivity() {
  const s = Number($('sensitivity').value);
  $('senseValue').textContent = s;
  $('line').style.left = `${thresholds(s).ratio * 100}%`;
  state.detector?.setSensitivity(s);
}
$('sensitivity').oninput = applySensitivity;

$('start').onclick = () => {
  const { w, h } = state.region;
  const scale = Math.min(1, ANALYSIS_WIDTH / w);
  small.width = Math.round(w * scale);
  small.height = Math.max(1, Math.round(h * scale));
  previous.width = w; previous.height = h;
  state.detector = new Detector({ mode: mode() });
  applySensitivity();
  state.elapsedMs = 0;
  state.lastTick = performance.now();
  state.phase = 'recording';
  refresh();
  setStatus('撮影中: 動画を再生してください');
  if (document.hidden) hiddenWarning();
};

$('pause').onclick = () => {
  if (state.phase === 'recording') {
    tick();
    state.phase = 'paused';
    setStatus('一時停止中');
  } else {
    state.phase = 'recording';
    state.lastTick = performance.now();
    setStatus('撮影中');
  }
  refresh();
};

function stopRecording() {
  if (state.phase === 'idle') return;
  const end = state.detector.finish(small.width);
  if (end.save && full.width) saveImage(full, 'auto', end.shift);
  state.phase = 'idle';
  state.detector = null;
  $('level').style.width = '0';
  refresh();
}
$('stop').onclick = () => { if (state.phase === 'recording') tick(); stopRecording(); };

$('manual').onclick = () => {
  if (state.phase === 'recording') tick();
  grab();
  if (!small.width) small.width = 1;
  const shift = state.phase === 'recording' ? state.detector.markSaved() : null;
  if (state.phase === 'idle') {
    // 撮影していないときの経過秒数は意味がないので残さない
    const keep = state.elapsedMs;
    state.elapsedMs = NaN;
    saveImage(full, 'manual', null);
    state.elapsedMs = keep;
  } else saveImage(full, 'manual', shift);
};

function tick() {
  if (state.phase !== 'recording' || !state.region || video.readyState < 2) return;
  const now = performance.now();
  const gap = now - state.lastTick;
  state.lastTick = now;
  state.elapsedMs += gap;
  $('clock').textContent = clockText(state.elapsedMs / 1000);
  if (gap > (mode() === 'scroll' ? 700 : 1500)) {
    warn('gap', `${clockText(state.elapsedMs / 1000)} ごろ、処理が ${(gap / 1000).toFixed(1)} 秒止まりました。この前後が抜けていないか確認してください。`);
  }
  previous.getContext('2d').drawImage(full, 0, 0); // 直前のコマを残しておく
  grab();
  smallCtx.imageSmoothingQuality = 'high';
  smallCtx.drawImage(full, 0, 0, small.width, small.height);
  const px = smallCtx.getImageData(0, 0, small.width, small.height).data;
  const r = state.detector.process(px, small.width, small.height, state.elapsedMs);
  if (r.savePrevious) saveImage(previous, 'auto', r.shift);
  if (r.save) saveImage(full, 'auto', r.shift);
  $('level').style.width = `${Math.min(1, r.score) * 100}%`;
  if (r.unsettledMs > 8000) {
    warn('unsettled', `${clockText(state.elapsedMs / 1000)} 譜面が落ち着かず、撮れていません。譜面のタイプ(横に流れる)や、囲んだ範囲に映像が入っていないかを確認してください。`);
  }
  setStatus(`撮影中: ${r.blank ? '範囲の中に譜面が見つかりません' : `${state.captures.length + state.pending}枚`}`);
}

// ページが裏に回っても止まりにくいよう、別スレッドの時計で動かす
const clock = new Worker(URL.createObjectURL(new Blob(
  [`setInterval(() => postMessage(0), ${TICK_MS})`], { type: 'text/javascript' })));
let queued = false;
clock.onmessage = () => {
  if (queued) return; // 処理が追いつかないときに溜めない
  queued = true;
  setTimeout(() => { queued = false; }, 0);
  try { tick(); } catch (e) { warn('tick', `判定中に問題が起きました: ${e.message}`); }
};

function hiddenWarning() {
  warn('hidden', `${clockText(state.elapsedMs / 1000)} ごろ、撮影ページが隠れました。抜けが起きることがあります。動画とは別のウィンドウで、見える位置に置いてください。`);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.phase === 'recording') hiddenWarning();
});
window.addEventListener('beforeunload', (e) => { if (state.phase !== 'idle' || state.pending) e.preventDefault(); });

applySensitivity();
refresh();
if (store.folder) setupFolder();
