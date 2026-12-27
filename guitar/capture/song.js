/** 曲名をフォルダ名として使える形にする。使えないときは理由を投げる(サーバーとサイト版で共通) */
export function checkSongName(raw) {
  const bad = (message) => Object.assign(new Error(message), { status: 400 });
  const name = String(raw ?? '').normalize('NFC').trim();
  if (!name) throw bad('曲名を入力してください');
  if (/[\\/:*?"<>|\u0000-\u001f\u007f]/.test(name)) throw bad('曲名に使えない文字があります( \\ / : * ? " < > | )');
  if (/^\.|\.$/.test(name)) throw bad('曲名の最初と最後に「.」は使えません');
  if (new TextEncoder().encode(name).length > 200) throw bad('曲名が長すぎます');
  return name;
}
