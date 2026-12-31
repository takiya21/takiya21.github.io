---
---
// 曲ページの上に、ほかの曲へ移るトグルを出す。曲は _data/songs.yml から作るので、曲を足すと全部の曲ページに出る
(() => {
  const songs = {{ site.data.songs | map: 'title' | jsonify }};
  const here = decodeURIComponent(location.pathname).split('/').pop().replace(/\.html$/, '').normalize('NFC');
  const nav = document.createElement('nav'), box = document.createElement('details'), head = document.createElement('summary');
  nav.setAttribute('aria-label', 'ほかの曲');
  nav.style.cssText = 'box-sizing:border-box;width:100%;max-width:420px;margin:0 0 8px;font-size:16px;line-height:1.5';
  box.style.cssText = 'margin:0;padding:0;border:1px solid #aab1b8;border-radius:6px;overflow:hidden';
  head.textContent = '曲を選ぶ';
  head.style.cssText = 'padding:9px 12px;cursor:pointer;font-weight:700';
  box.append(head);
  const add = (text, href) => {
    const a = document.createElement(href ? 'a' : 'b');
    a.textContent = href ? text : `✓ ${text}`;
    if (href) a.href = href; else a.setAttribute('aria-current', 'page');
    a.style.cssText = 'display:block;padding:10px 14px;border-top:1px solid #aab1b8;color:inherit;text-decoration:none';
    box.append(a);
  };
  for (const title of songs) add(title, title.normalize('NFC') === here ? '' : `${encodeURIComponent(title)}.html`);
  add('曲の一覧ページへ', './');
  // 開いたまま外を押すか、Escを押したら閉じる
  document.addEventListener('click', (e) => { if (!nav.contains(e.target)) box.open = false; });
  nav.addEventListener('keydown', (e) => { if (e.key === 'Escape') { box.open = false; head.focus(); } });
  nav.append(box);
  document.body.prepend(nav);
})();
