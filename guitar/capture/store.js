// 画像の保存先(サイト版)。本人が選んだフォルダの中の 曲名/ に、ブラウザから直接保存する。外へは送らない。
import { checkSongName } from './song.js';

let root = null;

// ---- 選んだフォルダを覚えておく(次に開いたとき、許可だけで使える) ----
function memory(mode, run) {
  return new Promise((ok, fail) => {
    const req = indexedDB.open('tab-capture', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('folder');
    req.onerror = () => fail(req.error);
    req.onsuccess = () => {
      const tx = req.result.transaction('folder', mode), r = run(tx.objectStore('folder'));
      tx.oncomplete = () => { req.result.close(); ok(r.result); };
      tx.onerror = tx.onabort = () => { req.result.close(); fail(tx.error); };
    };
  });
}

export const folder = {
  supported: 'showDirectoryPicker' in window && !!navigator.mediaDevices?.getDisplayMedia,
  get name() { return root?.name ?? null; },
  /** 前に選んだフォルダ。許可が残っていればそのまま使う */
  async last() {
    const handle = await memory('readonly', (s) => s.get('root')).catch(() => null);
    if (handle && await handle.queryPermission({ mode: 'readwrite' }) === 'granted') root = handle;
    return handle ?? null;
  },
  async use(handle) {
    if (await handle.requestPermission({ mode: 'readwrite' }) !== 'granted') throw new Error('フォルダへの保存が許可されませんでした');
    root = handle;
  },
  async pick() {
    const handle = await window.showDirectoryPicker({ id: 'tab-capture', mode: 'readwrite' });
    await folder.use(handle);
    await memory('readwrite', (s) => s.put(handle, 'root')).catch(() => {}); // 覚えられなくても、今回は使える
  },
};

// ---- 保存 ----
const missing = (e) => { if (e.name === 'NotFoundError') return null; throw e; };

/** 同じ曲への書き込みは、別のタブからも含めて1つずつ行う */
const locked = (song, run) => navigator.locks.request(`tab-capture:${song}`, async () => {
  try { return await run(); } catch (e) {
    if (e.name === 'NotFoundError') throw new Error('保存先のフォルダが見つかりません。移動や削除をしていないか確認してください');
    if (e.name === 'NotAllowedError') throw new Error('フォルダへの保存が許可されていません。ページを開き直して、フォルダを選び直してください');
    if (e.name === 'QuotaExceededError') throw new Error('空き容量が足りません');
    throw e;
  }
});

async function write(dir, name, data) {
  const out = await (await dir.getFileHandle(name, { create: true })).createWritable();
  try { await out.write(data); } catch (e) { await out.abort().catch(() => {}); throw e; }
  await out.close(); // ここで初めて本物のファイルに置き換わる
}

async function load(dir, song) {
  const file = await dir.getFileHandle('captures.json').catch(missing);
  if (!file) return { version: 1, song, nextNumber: 1, sessions: 0, captures: [] };
  let data;
  try { data = JSON.parse(await (await file.getFile()).text()); } catch (e) { if (!(e instanceof SyntaxError)) throw e; }
  if (!Array.isArray(data?.captures)) throw new Error('captures.json が壊れているため、上書きせずに止めました');
  return data;
}
const save = (dir, data) => write(dir, 'captures.json', JSON.stringify(data, null, 2) + '\n');

async function numbers(dir) {
  const list = [];
  for await (const name of dir.keys()) { const m = /^(\d+)\.png$/i.exec(name); if (m) list.push(Number(m[1])); }
  return list;
}

export async function open(raw, append) {
  const song = checkSongName(raw);
  return locked(song, async () => {
    const old = await root.getDirectoryHandle(song).catch(missing);
    if (old && !append) {
      const n = (await numbers(old)).length;
      if (n || (await load(old, song)).captures.length) {
        throw Object.assign(new Error(`「${song}」のフォルダは既にあります(画像 ${n} 枚)`), { code: 'exists' });
      }
    }
    const dir = old ?? await root.getDirectoryHandle(song, { create: true });
    const data = await load(dir, song);
    data.sessions = (data.sessions ?? 0) + 1;
    await save(dir, data);
    return data;
  });
}

export function add(song, png, meta) {
  return locked(song, async () => {
    const dir = await root.getDirectoryHandle(song), data = await load(dir, song);
    const number = Math.max(data.nextNumber ?? 1, ...(await numbers(dir)).map((n) => n + 1)); // 使った番号は使い回さない
    const file = `${String(number).padStart(3, '0')}.png`;
    await write(dir, file, png);
    const head = new DataView(await png.slice(16, 24).arrayBuffer());
    const capture = { file, ...JSON.parse(JSON.stringify(meta)), width: head.getUint32(0), height: head.getUint32(4), savedAt: new Date().toISOString() };
    data.captures.push(capture);
    data.nextNumber = number + 1;
    await save(dir, data);
    return capture;
  });
}

export function remove(song, file) {
  return locked(song, async () => {
    const dir = await root.getDirectoryHandle(song), data = await load(dir, song), i = data.captures.findIndex((c) => c.file === file);
    if (i < 0) throw new Error('その画像は一覧にありません');
    await dir.removeEntry(file).catch(missing);
    data.captures.splice(i, 1);
    await save(dir, data);
    return data;
  });
}

export async function image(song, file) {
  const dir = await root.getDirectoryHandle(song);
  return URL.createObjectURL(await (await dir.getFileHandle(file)).getFile());
}
