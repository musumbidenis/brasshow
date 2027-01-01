/* ---- choosing photographs, one for each page ---- */
const isPicture = async f => {
  if (/^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif|gif|bmp)$/i.test(f.name || '')) return true;
  try {
    const h = new Uint8Array(await f.slice(0, 4).arrayBuffer());
    return (h[0] === 255 && h[1] === 216) || (h[0] === 137 && h[1] === 80);
  } catch (e) {
    return false;
  }
};
let PH = null;
const phSay = k =>
  !k
    ? ['', 'Looking at the picture…']
    : k.bad
      ? ['warn', k.bad]
      : k.votes < 60
        ? ['warn', 'No music was seen here. Is it the right picture?']
        : k.S < 8
          ? ['warn', 'Too small. Move closer so that one page fills the screen.']
          : k.light < 62
            ? ['warn', 'Very dark. Take it again in better light.']
            : k.soft > k.blur
              ? ['warn', 'Blurred. Hold still and tap the page to focus.']
              : ['', 'Looks good.'];
function photos(files, add) {
  if (!PH || !$('phDlg').open) PH = { add: !!add, L: [] };
  for (const f of files) {
    const p = { f, url: URL.createObjectURL(f), look: null };
    PH.L.push(p);
    (async () => {
      try {
        const c = await pictureOf(f, 2600),
          q = grey(c);
        c.width = 0;
        p.look = await (await scanner())('look', q);
        p.look.blur = 2.6;
      } catch (e) {
        p.look = { bad: e instanceof Msg ? e.message : 'This picture could not be checked.' };
      }
      if (PH && PH.L.includes(p)) drawPhotos();
    })();
  }
  if ($('openDlg').open) $('openDlg').close();
  if ($('mixDlg').open) $('mixDlg').close();
  drawPhotos();
  if (!$('phDlg').open) {
    $('phTi').value = '';
    $('phI').innerHTML = instList();
    $('phI').value = (PH.add ? null : mem.get('inst')) || 'trumpet';
    $('phDlg').showModal();
  }
}
function drawPhotos() {
  $('phL').innerHTML = PH.L.map((p, i) => {
    const [c, t] = phSay(p.look);
    return `<li data-i="${i}"><img src="${p.url}" alt=""><div><b>Page ${i + 1}</b><small class="${c}">${esc(t)}</small></div><button class="ix" data-a="up" aria-label="Move page ${i + 1} up"${i ? '' : ' disabled'}>${ICO('M12 19V5M6 11l6-6 6 6')}</button><button class="ix" data-a="rm" aria-label="Remove page ${i + 1}">${ICO('M6 6l12 12M18 6L6 18')}</button></li>`;
  }).join('');
  $('phGo').disabled = !PH.L.length;
  $('phGo').textContent = PH.L.length > 1 ? `Read ${PH.L.length} pages` : 'Read the music';
}
$('phL').onclick = e => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  const i = +b.closest('[data-i]').dataset.i,
    L = PH.L;
  if (b.dataset.a === 'rm') URL.revokeObjectURL(L.splice(i, 1)[0].url);
  else [L[i - 1], L[i]] = [L[i], L[i - 1]];
  drawPhotos();
};
for (const id of ['phCam', 'phAdd'])
  $(id).onchange = () => {
    const f = [...$(id).files];
    $(id).value = '';
    if (f.length) photos(f, PH.add);
  };
$('phDlg').addEventListener('close', () => {
  if (PH) PH.L.forEach(p => URL.revokeObjectURL(p.url));
});
$('phGo').onclick = () => {
  const { L, add } = PH,
    title = $('phTi').value.replace(/\s+/g, ' ').trim(),
    F = { raw: L.map(p => p.f), n: L.length, name: title || 'Photographed music', title };
  $('phDlg').close();
  PH = null;
  mem.set('asked', 1);
  take([{ name: F.name, made: F, title, inst: $('phI').value }], add);
};
