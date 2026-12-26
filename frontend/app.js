const LIMIT = 90; // giây mỗi câu
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
let RD = {}, RX = null, voices = [], items = [], i = 0, run = 0, left = 0, timer = null, paused = false, ctx = null;
const ruby = s => RX ? esc(s).replace(RX, m => `<ruby>${m}<rt>${RD[m]}</rt></ruby>`) : esc(s);
const view = v => ['set', 'run', 'end', 'list'].forEach(x => { $(x).hidden = x !== v; });

/* ----- đọc bằng giọng tiếng Nhật của trình duyệt ----- */
function loadVoices() {
  voices = (window.speechSynthesis?.getVoices() || []).filter(v => /^ja/i.test(v.lang));
  const cur = $('voice').value || localStorage.hdVoice;
  $('voice').innerHTML = voices.map(v => `<option>${esc(v.name)}</option>`).join('') || '<option value="">Chưa có giọng Nhật</option>';
  if (voices.some(v => v.name === cur)) $('voice').value = cur;
}
loadVoices(); window.speechSynthesis?.addEventListener('voiceschanged', loadVoices);
$('voice').onchange = () => { localStorage.hdVoice = $('voice').value; };
let endSay = () => {};
const hush = () => { window.speechSynthesis?.cancel(); endSay(); };
function say(text) { // trả về false nếu máy không đọc được
  hush();
  const voice = voices.find(v => v.name === $('voice').value) || voices[0];
  if (!voice) return Promise.resolve(false);
  return new Promise(res => {
    const u = new SpeechSynthesisUtterance(text), guard = setTimeout(() => res(false), 6000 + text.length * 450);
    const end = ok => { clearTimeout(guard); res(ok); };
    endSay = () => end(true); u.voice = voice; u.lang = 'ja-JP'; u.rate = +$('rate').value;
    u.onend = () => end(true); u.onerror = e => end(/cancel|interrupt/.test(e.error));
    window.keep = u; speechSynthesis.speak(u);
  });
}
document.addEventListener('click', e => { const b = e.target.closest('[data-say]'); if (b) say(b.dataset.say); });
function beep() {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.value = 660; g.gain.value = .15; o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + .35);
}

/* ----- hiển thị ----- */
const qHtml = q => `<p class="jq">${ruby(q.q)}</p><p class="dim">${esc(q.vi)}</p>`;
const LABEL = ['Ý chính', 'Lý do', 'Mở rộng'];
const row = (name, t) => t.ja ? `<dt>${name}</dt><dd>${ruby(t.ja)}<span class="sm dim">${esc(t.vi)}</span></dd>` : '';
const tipHtml = (q, k) => `<div class="tip"><b>Gợi ý trả lời</b>${q.edited ? ' <span class="sm dim">(bạn đã sửa)</span>' : ''}${q.pattern ? ` <span class="sm dim">Dùng: ${esc(q.pattern)}</span>` : ''}
  <dl>${q.tips.map((t, n) => row(LABEL[n], t)).join('')}${q.no ? row('Nếu いいえ', q.no) : ''}</dl>
  <button data-say="${esc(q.tips.map(t => t.ja).join(''))}">Nghe gợi ý</button> <button data-edit="${k}">Sửa gợi ý</button></div>`;

/* ----- sửa gợi ý: lưu qua backend vào goi-y-cua-toi.json ----- */
let resumeAfterEdit = false;
const area = (name, label, t) => `<label>${label}<textarea name="${name}ja" rows="2" lang="ja">${esc(t.ja)}</textarea></label><textarea class="v" name="${name}vi" rows="1" aria-label="${label}, nghĩa tiếng Việt" placeholder="Nghĩa tiếng Việt (không bắt buộc)">${esc(t.vi)}</textarea>`;
function edit(k, box) {
  const q = items[k];
  if (box.id === 'tip' && timer) { resumeAfterEdit = true; stopClock(); } // đang sửa thì không tính giờ
  box.innerHTML = `<form class="tip"><b>Sửa gợi ý</b> <span class="sm dim">Ý nào không cần thì để trống.</span>${q.tips.map((t, n) => area(n, LABEL[n], t)).join('')}${q.no ? area('no', 'Nếu いいえ', q.no) : ''}
    <div class="row"><button class="red">Lưu</button><button type="button" data-x="cancel">Hủy</button>${q.edited ? '<button type="button" data-x="reset">Về gợi ý gốc</button>' : ''}</div><p class="sm" role="status"></p></form>`;
  const form = box.firstChild, close = () => { box.innerHTML = tipHtml(items[k], k); if (box.id === 'tip' && resumeAfterEdit) { resumeAfterEdit = false; resume(); } };
  const send = async body => {
    form.lastChild.textContent = 'Đang lưu…';
    try {
      const r = await fetch('/api/tips', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q: q.q, ...body }) });
      if (!r.ok) throw r.status;
      Object.assign(items[k], await r.json()); close();
    } catch (e) { form.lastChild.textContent = e === 400 ? 'Cần viết ít nhất một ý bằng tiếng Nhật.' : 'Chưa lưu được. Kiểm tra cửa sổ server còn chạy không rồi bấm Lưu lại.'; }
  };
  form.onsubmit = e => { e.preventDefault(); const f = form.elements, t = n => ({ ja: f[n + 'ja'].value, vi: f[n + 'vi'].value }); send({ tips: [t(0), t(1), t(2)], ...(q.no && { no: t('no') }) }); };
  form.onclick = e => { const x = e.target.dataset.x; if (x === 'cancel') close(); if (x === 'reset') send({ reset: true }); };
  form.elements[0].focus();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-edit]'); if (b) edit(+b.dataset.edit, b.closest('.tip').parentElement); });
// Đang sửa dở thì nhắc lưu, tránh mất chữ vừa gõ
function guard() {
  const f = document.querySelector('section:not([hidden]) form'); if (!f) return true;
  f.lastChild.textContent = 'Bạn đang sửa dở. Bấm Lưu hoặc Hủy trước đã.'; f.scrollIntoView({ block: 'center' }); return false;
}
function showHint(on) { $('tip').innerHTML = on ? tipHtml(items[i], i) : ''; $('hint').textContent = on ? 'Ẩn gợi ý' : 'Xem gợi ý'; }
const card = (q, k, name) => `<article class="card"><div class="sm dim">${name}, ${esc(q.kind.toLowerCase())}, chủ đề ${esc(q.topic)}. Nguồn: ${esc(q.src)}</div>${qHtml(q)}<button data-say="${esc(q.q)}">Nghe câu hỏi</button><div>${tipHtml(q, k)}</div></article>`;
function clock() {
  const s = Math.ceil(left);
  $('time').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  $('bar').style.width = 100 * left / LIMIT + '%';
}

/* ----- một lượt ----- */
async function start() {
  ctx ??= new AudioContext(); ctx.resume(); $('msg').textContent = '';
  try {
    const r = await fetch('/api/round?topic=' + $('topic').value + ($('general').checked ? '&general=1' : '')); if (!r.ok) throw 0;
    items = await r.json();
  } catch { view('set'); $('msg').textContent = 'Không gọi được backend. Kiểm tra cửa sổ server còn chạy không.'; return; }
  i = 0; ask();
}
const reveal = () => { $('q').innerHTML = qHtml(items[i]); $('reveal').hidden = true; };
async function ask() {
  const me = ++run, q = items[i]; view('run'); scrollTo(0, 0); stopClock(); paused = false; left = LIMIT; clock();
  $('q').innerHTML = ''; showHint(false); resumeAfterEdit = false; $('pos').textContent = `Câu ${i + 1}/5. ${q.kind}. Đang đọc…`;
  $('done').textContent = 'Trả lời xong'; $('done').disabled = $('pause').disabled = $('hint').disabled = true; $('pause').hidden = $('hint').hidden = $('reveal').hidden = false; $('pause').textContent = 'Dừng đếm giờ';
  if ($('show').checked) reveal();
  const ok = await say(q.q); if (me !== run) return;
  if (!ok) { reveal(); $('msg').textContent = 'Trình duyệt này không đọc được tiếng Nhật nên câu hỏi hiện bằng chữ. Hãy thử Chrome hoặc Edge.'; }
  $('pos').textContent = `Câu ${i + 1}/5. ${q.kind}. Đến lượt bạn trả lời.`; $('done').disabled = $('pause').disabled = $('hint').disabled = false; resume();
}
function resume() { // tính theo đồng hồ thật để không bị trôi khi chuyển tab
  const end = performance.now() + left * 1000;
  timer = setInterval(() => { left = Math.max(0, (end - performance.now()) / 1000); clock(); if (!left) { beep(); finish(); } }, 100);
}
const stopClock = () => { clearInterval(timer); timer = null; };
function finish() {
  stopClock(); hush();
  if ($('exam').checked) return next();
  reveal(); showHint(true); $('pause').hidden = $('hint').hidden = true; $('pos').textContent = `Câu ${i + 1}/5. ${items[i].kind}.`;
  $('done').textContent = i < 4 ? 'Câu tiếp theo' : 'Xem lại cả lượt';
}
function next() {
  hush(); if (++i < items.length) return ask();
  run++; view('end'); scrollTo(0, 0);
  $('all').innerHTML = items.map((q, k) => card(q, k, `Câu ${k + 1}`)).join('');
}
$('go').onclick = $('more').onclick = () => guard() && start();
$('hint').onclick = () => guard() && showHint(!$('tip').innerHTML);
$('done').onclick = () => guard() && ($('pause').hidden ? next() : finish());
$('again').onclick = () => { if (!$('done').disabled) say(items[i].q); };
$('reveal').onclick = reveal;
$('pause').onclick = () => { if (!guard()) return; paused = !paused; if (paused) stopClock(); else resume(); $('pause').textContent = paused ? 'Đếm giờ tiếp' : 'Dừng đếm giờ'; };
$('quit').onclick = $('home').onclick = () => { if (!guard()) return; run++; stopClock(); hush(); view('set'); };

/* ----- danh sách tất cả câu hỏi ----- */
let shown = '1';
function drawList() {
  const L = items.map((q, k) => [q, k]).filter(([q]) => shown === 'all' || (shown === 'mine' ? q.edited : shown === 'general' ? q.general : !q.general && q.lesson === +shown));
  $('count').textContent = shown === 'mine' && !L.length ? 'Bạn chưa sửa gợi ý nào.' : `${L.length} câu`;
  $('rows').innerHTML = L.map(([q, k]) => card(q, k, `Bài ${q.lesson}`)).join('');
}
$('tolist').onclick = async () => {
  $('msg').textContent = '';
  try { const r = await fetch('/api/questions'); if (!r.ok) throw 0; items = await r.json(); }
  catch { $('msg').textContent = 'Không gọi được backend. Kiểm tra cửa sổ server còn chạy không.'; return; }
  const T = [...new Map(items.map(q => [q.lesson, q.topic]))];
  $('filter').innerHTML = T.map(([n, t]) => `<option value="${n}">Bài ${n}: ${esc(t)}</option>`).join('') + '<option value="general">Câu cũ (không hỏi)</option><option value="mine">Các câu mình đã sửa</option><option value="all">Tất cả</option>';
  $('filter').value = shown; view('list'); scrollTo(0, 0); drawList();
};
$('filter').onchange = () => { if (guard()) { shown = $('filter').value; drawList(); } else $('filter').value = shown; };
$('listhome').onclick = () => { if (guard()) { hush(); view('set'); } };
$('rb').onchange = () => document.body.classList.toggle('norb', !$('rb').checked);

(async () => {
  try { RD = await (await fetch('furigana.json')).json(); RX = new RegExp(Object.keys(RD).sort((a, b) => b.length - a.length).join('|'), 'g'); } catch { /* vẫn chạy khi thiếu furigana */ }
  const t = await (await fetch('/api/topics')).json();
  $('topic').insertAdjacentHTML('beforeend', t.map(x => `<option value="${x.id}">Bài ${x.id}: ${esc(x.title)}</option>`).join(''));
})();
