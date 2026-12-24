const $ = id => document.getElementById(id)
const API = ''
const HIST_KEY = 'am-history'

/* order ID: rrama-ord- + 5 angka acak */
const randOrderId = () => 'rrama-ord-' + String(Math.floor(10000 + Math.random() * 90000))

/* storage */
const readHist = () => { try { return JSON.parse(localStorage.getItem(HIST_KEY) || '[]') } catch { return [] } }
const writeHist = list => { try { localStorage.setItem(HIST_KEY, JSON.stringify(list)) } catch {} }

function saveSuccess({ email, orderId, planName, validUntil, method }) {
  const list = readHist()
  list.unshift({ email, orderId: orderId || '-', plan: planName || 'Alight Motion Prem', validUntil: validUntil || '-', method, at: new Date().toISOString() })
  writeHist(list)
  renderHistory(); loadMe()
}

/* tampilan */
let view = 'home'
function showView(name) {
  stopTut()
  view = name
  const id = { home: 'v-manual', guide: 'v-guide', history: 'v-history', result: 'v-result' }[name]
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === id))
  if (name === 'history') renderHistory()
}
$('guideBtn').onclick = () => showView(view === 'guide' ? 'home' : 'guide')
$('histBtn').onclick = () => showView(view === 'history' ? 'home' : 'history')
document.querySelectorAll('.back').forEach(b => b.onclick = () => showView('home'))

/* tema */
const setTheme = t => { document.documentElement.dataset.theme = t; try { localStorage.setItem('am-theme', t) } catch {} }
try { setTheme(localStorage.getItem('am-theme') || 'dark') } catch { setTheme('dark') }
$('themeBtn').onclick = () => setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light')

/* mode ringan */
$('liteSw').checked = 'lite' in document.documentElement.dataset
$('liteSw').onchange = () => {
  const on = $('liteSw').checked
  document.documentElement.toggleAttribute('data-lite', on)
  try { on ? localStorage.setItem('am-lite', '1') : localStorage.removeItem('am-lite') } catch {}
}

/* mode & steps */
let mode = 'manual'
let step = 1
function setMode(m) {
  mode = m
  $('modeManual').classList.toggle('on', m === 'manual')
  $('modeAuto').classList.toggle('on', m === 'auto')
  $('manualCard').hidden = m !== 'manual'
  $('autoCard').hidden = m !== 'auto'
  showStep(step)
}
$('modeManual').onclick = () => setMode('manual')
$('modeAuto').onclick = () => setMode('auto')
function showStep(n) {
  step = n
  document.querySelectorAll('#steps .st').forEach(el => {
    const s = Number(el.dataset.s)
    el.classList.toggle('on', s === n)
    el.classList.toggle('done', s < n)
  })
  $('p1').hidden = mode !== 'manual' || n !== 1
  $('p2').hidden = mode !== 'manual' || n !== 2
  $('p3').hidden = mode !== 'manual' || n !== 3
}

/* helpers */
const busy = (b, on, t) => { b.disabled = on; if (t) b.innerHTML = t }
const say = (id, txt, ok) => { const m = $(id); m.textContent = txt; m.className = 'msg ' + (ok ? 'ok' : 'err') }
async function post(path, body) {
  const r = await fetch(API + '/api/proxy?path=' + path, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
  })
  return r.json()
}

/* manual: kirim link */
$('b1').onclick = async () => {
  const em = $('em').value.trim()
  if (!em.includes('@')) return say('m1', 'Email tidak valid', 0)
  const b = $('b1'); busy(b, true, 'Mengirim...')
  $('manLog').replaceChildren()
  const done = logStep('Mengirim link verifikasi ke ' + em + '...', 'manLog')
  try {
    const j = await post('send-link', { email: em })
    if (j.ok || j.success) { done(true, 'Link terkirim ke ' + em); $('w-em').textContent = em; say('m1', 'Link terkirim, cek email', 1); showStep(2); saveLink(em) }
    else { done(false, j.message || j.error || 'Gagal mengirim link'); say('m1', j.message || j.error || 'Gagal mengirim link', 0) }
  } catch (e) { done(false, 'server gak nyambung'); say('m1', 'server gak nyambung: ' + e.message, 0) }
  busy(b, false, '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4z"/></svg> Kirim Magic Link')
}
$('b2').onclick = () => { dropLink(); showStep(1) }

/* langkah magic link disimpan 1 jam, jadi tidak hilang kalau browser memuat ulang halaman */
const LINK_KEY = 'am-link'
const readLink = () => { try { return JSON.parse(localStorage.getItem(LINK_KEY)) } catch { return null } }
const dropLink = () => { try { localStorage.removeItem(LINK_KEY) } catch {} }
function saveLink(email) {
  const at = Date.now()
  try { localStorage.setItem(LINK_KEY, JSON.stringify({ email, uid: ME?.id, at })) } catch {}
  cooldown(at)
}
let coolTimer = null
function cooldown(at) {
  const tick = () => {
    const s = Math.ceil((at + 60000 - Date.now()) / 1000), b = $('reBtn')
    b.disabled = s > 0
    b.textContent = s > 0 ? 'Kirim ulang link (' + s + ' dtk)' : 'Kirim ulang link'
    if (s <= 0) clearInterval(coolTimer)
  }
  clearInterval(coolTimer); coolTimer = setInterval(tick, 1000); tick()
}
let restored = false
function restoreLink() {
  if (restored) return
  restored = true
  const x = readLink()
  if (!x || x.uid !== ME.id || Date.now() - x.at > 3600000) return
  $('em').value = $('w-em').textContent = x.email
  showStep(2); cooldown(x.at); setTab('act')
}
$('reBtn').onclick = async () => {
  const b = $('reBtn'), email = $('w-em').textContent
  b.disabled = true; b.textContent = 'Mengirim...'
  const done = logStep('Mengirim ulang link...', 'manLog')
  try {
    const j = await post('send-link', { email })
    if (j.ok || j.success) { done(true, 'Link baru terkirim'); say('m2', 'Link baru terkirim, cek email', 1); return saveLink(email) }
    done(false, j.message || j.error || 'Gagal mengirim link'); say('m2', j.message || j.error || 'Gagal mengirim link', 0)
  } catch (e) { done(false, 'server gak nyambung'); say('m2', 'server gak nyambung: ' + e.message, 0) }
  b.disabled = false; b.textContent = 'Kirim ulang link'
}
$('pasteBtn').onclick = async () => {
  try {
    const t = (await navigator.clipboard.readText()).trim()
    if (!t) return toast('Clipboard kosong, salin link dari email dulu')
    $('lk').value = t
  } catch { $('lk').focus(); toast('Browser tidak mengizinkan. Tekan tahan kolomnya, lalu pilih Tempel') }
}

/* manual: verifikasi */
$('b3').onclick = once(async () => {
  const raw = $('lk').value.trim()
  if (!raw) return say('m2', 'Link kosong', 0)
  const b = $('b3'); busy(b, true, 'Memverifikasi...')
  note('Link login diterima', true, 'manLog')
  const done = logStep('Cek token dan verifikasi link (bisa 5-25 detik)...', 'manLog')
  try {
    const j = await activate('verify-link', { email: $('w-em').textContent, magicLink: raw, customOrderId: randOrderId() })
    if (j.ok && j.premiumActive) {
      done(true, 'Verifikasi berhasil')
      const u = j.userData || {}
      note('Paket ' + (u.planName || 'Prem') + ' aktif', true, 'manLog')
      if (typeof j.tokens === 'number') note('Sisa token: ' + j.tokens, true, 'manLog')
      note('Tersimpan di Riwayat', true, 'manLog')
      note('Selesai: akun berhasil diaktifkan', true, 'manLog')
      $('resultBox').replaceChildren(resultBlock({ email: u.email, orderId: u.orderId, planName: u.planName, validUntil: u.validUntil }, 'manual'))
      saveSuccess({ email: u.email, orderId: u.orderId, planName: u.planName, validUntil: u.validUntil, method: 'manual' })
      askReview()
      keepLog('manLog')
  $('manLog').closest('.logbox').scrollIntoView({ block: 'center', behavior: gerak() }) // jangan tertutup dock
      await countLog('manLog', 'halaman berhasil')
      dropLink(); showStep(1); showView('result'); loadMe()
    } else { done(false, j.message || j.error || 'Verifikasi gagal'); say('m2', j.message || j.error || 'Verifikasi gagal', 0); loadMe() }
  } catch (e) { done(false, 'server gak nyambung'); say('m2', 'server gak nyambung: ' + e.message, 0) }
  busy(b, false, 'Verifikasi')
})

/* auto generate */
/* jumlah akun (1-5) */
let qty = 1, maxQty = 5
const autoLabel = () => '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg> Generate ' + qty + ' Akun Prem'
function setQty(n) {
  qty = Math.min(maxQty, Math.max(1, n))
  $('qOut').textContent = qty
  $('qMinus').disabled = qty <= 1
  $('qPlus').disabled = qty >= maxQty
  $('bgAuto').innerHTML = autoLabel()
}
$('qMinus').onclick = () => setQty(qty - 1)
$('qPlus').onclick = () => setQty(qty + 1)
setQty(1)

function resultNote(txt, ok) { const m = document.createElement('div'); m.className = 'msg ' + (ok ? 'ok' : 'err'); m.textContent = txt; return m }
// satu baris log per tahap; detiknya berjalan selama tahap itu belum selesai
function logStep(text, id = 'genLog') {
  const li = document.createElement('li'), t = document.createElement('span'), time = document.createElement('small')
  li.className = 'run'; t.textContent = text; li.append(t, time); $(id).append(li)
  // yang terbaru ada di bawah: geser isi kotaknya, halaman hanya digeser saat baris pertama
  const ul = $(id); ul.scrollTop = ul.scrollHeight
  if (ul.children.length === 1) ul.closest('.logbox').scrollIntoView({ block: 'center', behavior: gerak() })
  const start = Date.now(), tick = () => time.textContent = Math.round((Date.now() - start) / 1000) + ' dtk'
  tick(); const timer = setInterval(tick, 1000)
  return (ok, msg) => {
    clearInterval(timer); tick(); li.className = ok ? 'ok' : 'err'; if (msg) t.textContent = msg
    if (!ok && ME && ME.role !== 'admin') li.append(reportButton($(id), id === 'genLog' ? 'Generate otomatis gagal' : 'Aktivasi manual gagal'))
  }
}
// kirim seluruh log proses ke chat admin dalam sekali tekan
function reportText(ul, title) {
  const head = title + ' (' + new Date().toLocaleString('id-ID') + ')'
  const lines = [...ul.querySelectorAll('li')].map(li => (li.classList.contains('err') ? '✕ ' : '✓ ') + li.querySelector('span').textContent.replace(/https?:\/\/\S+/g, '[link]'))
  // chat dibatasi 500 huruf: yang dipertahankan baris terakhir, tempat errornya
  return head + '\n' + lines.join('\n').slice(-(499 - head.length))
}
function reportButton(ul, title) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'mini'; b.textContent = 'Lapor gagal'
  b.onclick = async () => {
    b.disabled = true; b.textContent = 'Mengirim...'
    const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ body: reportText(ul, title) }) }).catch(() => null)
    if (!r || !r.ok) { b.disabled = false; b.textContent = 'Lapor gagal'; return toast('Laporan gagal dikirim', 'err') }
    b.textContent = 'Terkirim'
    toast('Log terkirim ke admin', 'ok')
    openChat()
  }
  return b
}
const note = (text, ok = true, id) => logStep(text, id)(ok)
function keepLog(id) {
  const copy = $(id).closest('.logbox').cloneNode(true)
  copy.querySelector('ul').removeAttribute('id')
  copy.querySelectorAll('button').forEach(b => b.remove())
  // halaman pindah ke hasil, jadi tombol lapor ikut dibawa
  if (copy.querySelector('li.err') && ME && ME.role !== 'admin') copy.append(reportButton(copy.querySelector('ul'), id === 'genLog' ? 'Generate otomatis gagal' : 'Aktivasi manual gagal'))
  $('resultBox').append(copy)
}
// hitung mundur di log: satu baris per detik sebelum pindah halaman
async function countLog(id, tujuan) {
  const teks = ['Menyiapkan ' + tujuan + '... 3', 'Merapikan detail akun... 2', 'Membuka ' + tujuan + '... 1']
  for (const t of teks) {
    const done = logStep(t, id)
    await new Promise(r => setTimeout(r, 1000))
    done(true)
  }
}
async function generate(btn) {
  if (btn.disabled) return
  const total = qty
  if (total > 1 && !await ask(total + ' akun akan dibuat' + (ME?.role === 'admin' ? '.' : ' dan memakai ' + total + ' token.'), { ok: 'Generate' })) return
  const box = $('resultBox')
  box.replaceChildren()
  $('genLog').replaceChildren()
  // tombol langsung berubah begitu ditekan, sebelum menunggu server
  busy(btn, true, 'Memproses...')
  $('qMinus').disabled = $('qPlus').disabled = true
  let okCount = 0
  for (let i = 1; i <= total; i++) {
    const label = total > 1 ? 'Akun ' + i + '/' + total + ': ' : ''
    const customOrderId = randOrderId()
    note(label + 'order ID ' + customOrderId + ' dibuat')
    const done = logStep(label + 'cek token dan buat akun (bisa 5-25 detik)...')
    try {
      const j = await activate('am/generate', { customOrderId })
      if (j.ok && j.success) {
        okCount++
        done(true, label + 'akun jadi: ' + j.email)
        box.append(resultBlock({ email: j.email, orderId: j.orderId, planName: j.planName, validUntil: j.validUntil }, 'auto'))
        saveSuccess({ email: j.email, orderId: j.orderId, planName: j.planName, validUntil: j.validUntil, method: 'auto' })
        note(label + 'paket ' + (j.planName || 'Prem') + ' aktif')
        if (typeof j.tokens === 'number') note(label + 'sisa token: ' + j.tokens)
        note(label + 'tersimpan di Riwayat')
      } else {
        const why = j.message || j.error || 'gagal dibuat'
        done(false, label + why); box.append(resultNote('Akun ' + i + ': ' + why, 0))
        if (j.stop) break
      }
    } catch (e) {
      done(false, label + 'server gak nyambung'); box.append(resultNote('server gak nyambung: ' + e.message, 0))
    }
  }
  loadMe()
  logStep('Selesai: ' + okCount + ' dari ' + total + ' akun berhasil')(okCount > 0)
  if (okCount) { box.append(resultNote(okCount + ' dari ' + total + ' akun berhasil dibuat', 1)); askReview() }
  keepLog('genLog')
  $('genLog').closest('.logbox').scrollIntoView({ block: 'center', behavior: gerak() }) // jangan tertutup dock
  await countLog('genLog', okCount ? 'halaman berhasil' : 'halaman hasil')
  showView('result')
  busy(btn, false, autoLabel())
  setQty(qty)
}
$('bgAuto').onclick = () => generate($('bgAuto'))

/* result card */
function copyBtn(text) {
  const b = document.createElement('button'); b.className = 'mini'; b.textContent = 'Salin'
  b.onclick = async () => {
    let ok = false
    try { await navigator.clipboard.writeText(text); ok = true } catch {}
    if (!ok) {
      const t = document.createElement('textarea'); t.value = text
      t.style.position = 'fixed'; t.style.opacity = '0'
      document.body.append(t); t.select()
      try { ok = document.execCommand('copy') } catch {}
      t.remove()
    }
    b.textContent = ok ? 'Disalin' : 'Gagal salin'
  }
  return b
}
function resultBlock({ email, orderId, planName, validUntil }, method) {
  const wrap = document.createElement('div')
  wrap.className = 'ok-card'
  const head = document.createElement('div'); head.className = 'row'
  const ic = document.createElement('span'); ic.className = 'sq'; ic.style.background = 'var(--ok)'; ic.style.color = '#0a0a0e'; ic.innerHTML = '<svg class="ic" viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>'
  const t = document.createElement('div')
  const badge = document.createElement('span'); badge.className = 'badge g'; badge.textContent = 'Prem sukses'
  const title = document.createElement('div'); title.style.cssText = 'font-weight:800;margin-top:6px;font-size:16px'; title.textContent = 'Akun siap digunakan'
  t.append(badge, title); head.append(ic, t); wrap.append(head)

  const acc = document.createElement('div'); acc.className = 'acc'
  const f = document.createElement('div'); f.className = 'field'
  const lbl = document.createElement('label'); lbl.textContent = 'Email Alight Motion'; lbl.style.width = '100%'
  const box = document.createElement('div'); box.textContent = email || '-'
  f.append(box, copyBtn(email || ''))
  acc.append(lbl, f)

  const kv = document.createElement('div'); kv.className = 'kvs'
  const left = document.createElement('div'); left.innerHTML = 'ORDER ID <b></b>'; left.querySelector('b').textContent = orderId || '-'
  const right = document.createElement('div'); right.className = 'g'; right.textContent = 'Berlaku s/d ' + (validUntil || '-')
  kv.append(left, right)
  acc.append(kv)

  wrap.append(acc)

  const g = document.createElement('div'); g.className = 'guidebox'
  const gh = document.createElement('b')
  const ol = document.createElement('ol')
  const steps = method === 'manual'
    ? ['Buka aplikasi Alight Motion di HP, lalu masuk ke menu Akun Saya.', 'Pilih Masuk dengan Email, lalu masukkan email pribadi yang tadi dipakai aktivasi.', 'Cek Gmail atau folder spam, lalu tekan link login dari Alight Motion.', 'Atau langsung masuk dengan akun Google.']
    : ['Buka aplikasi Alight Motion di HP, lalu masuk ke menu Akun Saya.', 'Pilih Masuk dengan Email, lalu ketik email hasil generate.', 'Lalu tekan tombol Login, jangan daftar.', 'Cek status dan masa aktif Prem di aplikasi Alight Motion.']
  gh.textContent = method === 'manual' ? 'Cara login dengan email ini' : 'Cara login akun yang baru dibuat'
  steps.forEach(x => { const li = document.createElement('li'); li.textContent = x; ol.append(li) })
  g.append(gh, ol)
  wrap.append(g)
  return wrap
}

/* stats, vip, history */
function renderStats() {
  /* dihitung per akun di server, bukan dari riwayat browser */
  const s = ME?.stats || { total: 0, today: 0 }
  $('st-total').textContent = s.total.toLocaleString('id-ID')
  $('st-today').textContent = s.today.toLocaleString('id-ID')
  $('st-all').textContent = (s.all || 0).toLocaleString('id-ID')
}
function emptyNote(box, text) { const e = document.createElement('div'); e.className = 'empty'; e.textContent = text; box.append(e) }
async function renderHistory() {
  const box = $('hist'), tok = $('tokHist'), pay = $('payHist')
  pay.replaceChildren()
  if (!ME) { box.replaceChildren(); tok.replaceChildren(); emptyNote(box, 'Masuk dulu untuk melihat riwayat.'); return }
  const r = await fetch('/api/me?history=1').catch(() => null)
  const j = r?.ok ? await r.json().catch(() => null) : null
  box.replaceChildren(); tok.replaceChildren()
  const server = (j?.accounts || []).map(x => ({ email: x.email, orderId: x.order_id, validUntil: x.valid_until, method: x.method, at: x.created_at }))
  // riwayat lama yang hanya ada di HP ini tetap ditampilkan
  const key = x => x.email + '|' + x.orderId, known = new Set(server.map(key))
  const list = [...server, ...readHist().filter(x => !known.has(key(x))).map(x => ({ ...x, local: true }))]
  if (!j) emptyNote(box, 'Riwayat dari server gagal dimuat. Coba buka lagi.')
  else if (!list.length) emptyNote(box, 'Belum ada riwayat aktivasi.')
  list.forEach(x => {
    const item = document.createElement('div'); item.className = 'item'
    line(item, 'b', x.email || '-')
    line(item, 'small', 'order ' + (x.orderId || '-') + ' · ' + (x.method === 'auto' ? 'auto' : 'manual') + (x.local ? ' · hanya di HP ini' : ''))
    line(item, 'small', 'berlaku s/d ' + (x.validUntil || '-') + ' · ' + new Date(x.at).toLocaleString('id-ID')).style.display = 'block'
    const salin = copyBtn(x.email || ''); salin.textContent = 'Salin email'; salin.style.marginTop = '8px'
    item.append(salin)
    box.append(item)
  })
  filterHist()
  if (!j) return emptyNote(pay, 'Status top up gagal dimuat.')
  if (!j.topups?.length) emptyNote(pay, 'Belum ada top up.')
  ;(j.topups || []).forEach(x => {
    const lewat = x.status === 'pending' && Date.parse(x.expired_at) < Date.now()
    const [label, warna] = { paid: ['Lunas', 'var(--ok)'], cancelled: ['Dibatalkan', 'var(--err)'], expired: ['Kedaluwarsa', 'var(--err)'] }[lewat ? 'expired' : x.status] || ['Menunggu pembayaran', '']
    const item = document.createElement('div'); item.className = 'item'
    item.dataset.s = x.status === 'paid' ? 'paid' : x.status === 'pending' && !lewat ? 'pending' : 'gagal'
    line(item, 'b', label).style.color = warna
    line(item, 'div', x.credit + ' kredit · Rp' + Number(x.total).toLocaleString('id-ID'))
    line(item, 'small', new Date(x.created_at).toLocaleString('id-ID'))
    if (item.dataset.s === 'gagal' && ME.role !== 'admin') {
      const lagi = document.createElement('button'); lagi.type = 'button'; lagi.className = 'mini'; lagi.textContent = 'Pesan lagi'; lagi.style.cssText = 'display:block;margin-top:8px'
      lagi.onclick = once(async () => { await bayar('create', x.credit) })
      item.append(lagi)
    }
    pay.append(item)
  })
  filterPay()
  if (!j.logs.length) emptyNote(tok, 'Belum ada riwayat token.')
  j.logs.forEach(x => {
    const item = document.createElement('div'); item.className = 'item'
    line(item, 'b', (x.delta > 0 ? '+' : '') + x.delta + ' token').style.color = x.delta > 0 ? 'var(--ok)' : 'var(--err)'
    line(item, 'div', x.reason)
    line(item, 'small', 'sisa ' + x.balance + ' · ' + new Date(x.created_at).toLocaleString('id-ID'))
    tok.append(item)
  })
}
function filterHist() {
  const q = $('histSearch').value.trim().toLowerCase(), items = [...$('hist').querySelectorAll('.item')]
  let found = 0
  items.forEach(x => { const hit = [...x.querySelectorAll('b,small')].some(el => el.textContent.toLowerCase().includes(q)); x.hidden = !hit; if (hit) found++ })
  $('histNone').hidden = !items.length || found > 0
}
$('histSearch').oninput = filterHist
function filterPay() {
  const s = document.querySelector('#payTabs .on').dataset.s, items = [...$('payHist').querySelectorAll('.item')]
  items.forEach(x => { x.hidden = !!s && x.dataset.s !== s })
  $('payNone').hidden = !items.length || items.some(x => !x.hidden)
}
$('payTabs').onclick = e => {
  const b = e.target.closest('button'); if (!b) return
  document.querySelectorAll('#payTabs button').forEach(x => x.classList.toggle('on', x === b))
  filterPay()
}
$('hTabs').onclick = e => {
  const b = e.target.closest('button'); if (!b) return
  document.querySelectorAll('#hTabs button').forEach(x => x.classList.toggle('on', x === b))
  document.querySelectorAll('[data-pane]').forEach(x => x.hidden = x.dataset.pane !== b.dataset.h)
}
$('clearHist').onclick = once(async () => {
  if (!ME) return needLogin()
  if (!await ask('Hapus semua riwayat akun? Riwayat token tidak ikut terhapus.', { ok: 'Hapus' })) return
  const r = await fetch('/api/me', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'clearHistory' }) }).catch(() => null)
  if (!r?.ok) return toast('Riwayat gagal dihapus', 'err')
  try { localStorage.removeItem(HIST_KEY) } catch {}
  renderHistory()
})
/* member: token, pengumuman, keluar */
let ME = null
// token dipotong dan dikembalikan oleh server
// peringatan kalau halaman mau ditutup saat aktivasi masih berjalan
let activating = 0
addEventListener('beforeunload', e => { if (activating) { e.preventDefault(); e.returnValue = '' } })
async function activate(path, data) {
  activating++
  try {
  const r = await fetch('/api/aktivasi', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path, data }) })
  const j = await r.json()
  return r.ok ? j : { ...j, ok: false, stop: true }
  } finally { activating-- }
}
function showPrices() { setTab('home'); const d = $('homeList').closest('details'); if (!d.open || d.classList.contains('closing')) d.querySelector('summary').click(); setTimeout(() => d.scrollIntoView({ behavior: gerak(), block: 'center' }), 300) }
/* bayar QRIS */
let payTimer = null, payClock = null
function closePay() { clearTimeout(payTimer); clearInterval(payClock); payTimer = null; $('payBox').hidden = true; document.body.style.overflow = '' }
const rp = n => 'Rp' + n.toLocaleString('id-ID')
function countdown(expired) {
  clearInterval(payClock)
  const end = new Date(expired).getTime()
  const tick = () => {
    const s = Math.max(0, Math.floor((end - Date.now()) / 1000))
    const two = n => String(n).padStart(2, '0')
    $('payLeft').textContent = !end ? '--:--' : !s ? 'Habis' : (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + two(Math.floor(s / 60) % 60) + ':' + two(s % 60)
  }
  tick(); payClock = setInterval(tick, 1000)
}
function showPay(pay, sandbox) {
  $('payBox').hidden = false
  $('payTitle').textContent = pay.credit + ' kredit'
  $('payQr').src = pay.qris
  $('payPrice').textContent = rp(pay.amount)
  $('payTax').textContent = rp(pay.total - pay.amount)
  $('payTotal').textContent = rp(pay.total)
  document.body.style.overflow = 'hidden'
  countdown(pay.expired)
  $('payInfo').textContent = (sandbox ? 'MODE UJI: token tidak akan ditambah. ' : '') + 'Bayar sebelum ' + new Date(pay.expired).toLocaleTimeString('id-ID') + '. Status dicek otomatis.'
}
function payCard(pay) {
  $('payCard').hidden = !pay
  if (pay) $('payCardText').textContent = pay.credit + ' kredit, Rp' + pay.total.toLocaleString('id-ID') + '. Berlaku sampai ' + new Date(pay.expired).toLocaleTimeString('id-ID') + '.'
}
function payResult(j) {
  // tagihan yang belum dibayar langsung membuka dialog dan tidak bisa ditutup
  if (j.state === 'pending') { payCard(j.pay); showPay(j.pay); if (!payTimer) pollPay(); return }
  if (j.state) payCard(null)
  closePay()
  if (j.state === 'paid') { loadMe(); ask(j.credit + ' kredit masuk. Mau langsung aktivasi?', { ok: 'Aktivasi sekarang', cancel: 'Nanti' }).then(y => { if (y) setTab('act') }) }
  else if (j.state === 'expired') toast('Tagihan kedaluwarsa, buat tagihan baru', 'err')
  else if (j.state === 'cancelled') toast('Tagihan dibatalkan')
  else if (j.state === 'sandbox') toast('Simulasi berhasil. Mode uji tidak menambah token')
}
async function bayar(action, credit, silent) {
  const r = await fetch('/api/bayar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, credit }) }).catch(() => null)
  const j = r ? await r.json().catch(() => ({})) : {}
  if (!r?.ok) { if (!silent) toast(j.message || 'Pembayaran gagal diproses', 'err'); return j }
  if (action === 'create' && j.pay) { payCard(j.pay); showPay(j.pay, j.sandbox); pollPay() } else payResult(j)
  return j
}
function pollPay() {
  clearTimeout(payTimer)
  payTimer = setTimeout(async () => {
    const j = document.hidden ? {} : await bayar('check', 0, true)
    if (!$('payBox').hidden && (!j.state || j.state === 'pending')) pollPay()
  }, 4000)
}
$('payResume').onclick = once(async () => { const j = await bayar('check'); if (j.state === 'pending') { showPay(j.pay); pollPay() } })
$('payCheck').onclick = once(async () => { const j = await bayar('check'); if (j.state === 'pending') toast('Belum ada pembayaran masuk') })
$('payCancel').onclick = once(async () => { await bayar('cancel') })
// pembayaran yang selesai saat web ditutup tetap dimasukkan begitu member membuka web lagi
let paySwept = false
function sweepPay() { if (!paySwept && ME && ME.role !== 'admin') { paySwept = true; bayar('check', 0, true) } }
function renderMe() {
  const isAdmin = ME.role === 'admin'
  $('tokCount').textContent = isAdmin ? '∞' : ME.tokens
  $('actTok').hidden = false; $('actTok').querySelector('b').textContent = isAdmin ? '∞' : ME.tokens
  $('noTokenCard').hidden = isAdmin || ME.tokens > 0
  $('adminBtn').hidden = !isAdmin
  $('goAct').hidden = !isAdmin && !(ME.tokens > 0)
  $('goAct').onclick = () => setTab('act')
  maxQty = isAdmin ? 5 : Math.min(5, Math.max(1, ME.tokens))
  $('qMax').textContent = !isAdmin && ME.tokens > 0 && ME.tokens < 5 ? ' Maksimal ' + maxQty + ' akun sesuai token kamu.' : ''
  if (!$('bgAuto').disabled) setQty(qty)
  $('lowCard').hidden = isAdmin || !(ME.tokens > 0 && ME.tokens <= 2)
  $('lowText').textContent = 'Token kamu tinggal ' + ME.tokens
  $('lowBtn').onclick = $('buyBtn').onclick = showPrices
  document.querySelectorAll('.csOpen').forEach(b => { b.hidden = isAdmin })
}
// tamu: halaman bisa dilihat, masuk/daftar baru diminta saat mau aktivasi
const toLogin = () => { location.href = '/login.html' }
async function needLogin() {
  if (await ask('Masuk atau daftar dulu untuk aktivasi', { ok: 'Masuk / Daftar' })) toLogin()
}
document.addEventListener('click', e => {
  if (ME || !e.target.closest('#b1,#b3,#bgAuto,#nav button[data-n="me"]')) return
  e.preventDefault(); e.stopImmediatePropagation()
  needLogin()
}, true)
function renderGuest(j) {
  $('memberBox').querySelector('.row').hidden = true
  $('noTokenCard').hidden = $('lowCard').hidden = $('adminBtn').hidden = true
  document.querySelectorAll('.csOpen').forEach(b => { b.hidden = true })
  $('guestCard').hidden = false
  $('memberBox').before($('guestCard')) // tamu: tombol masuk dulu, daftar harga di bawahnya
  $('guestBtn').onclick = toLogin
  $('goAct').hidden = true
  document.querySelectorAll('.stats .stat:not(.all)').forEach(x => x.hidden = true)
  $('st-all').textContent = (j.stats.all || 0).toLocaleString('id-ID')
  renderExtra(j)
  $('histBtn').hidden = true
  $('revList').closest('.card').hidden = !j.reviews.length
}
async function loadMe() {
  const r = await fetch('/api/me').catch(() => null)
  const j = r ? await r.json().catch(() => ({})) : {}
  if (!r?.ok) {
    document.body.style.visibility = 'visible'
    if (r?.status !== 403) {
      await ask(j.message || 'Server tidak bisa dihubungi', { ok: 'Coba lagi', cancel: '' })
      return location.reload()
    }
    await ask(j.message || 'Akun tidak aktif', { cancel: '' })
    await fetch('/api/logout', { method: 'POST' }).catch(() => {})
    return location.replace('/login.html')
  }
  ME = j.user
  if (!ME) { renderGuest(j); document.body.style.visibility = 'visible'; return }
  renderStats()
  renderMe(); renderExtra(j); sweepPay(); restoreLink()
  document.body.style.visibility = 'visible'
}
async function loadBroadcasts() {
  const r = await fetch('/api/broadcast')
  if (!r.ok) return
  const j = await r.json()
  const box = $('bcMsgs'); box.innerHTML = ''
  let off = ''
  try { off = localStorage.getItem('bc-off') } catch (e) {}
  $('broadcastBox').hidden = !j.items.length || off === String(j.items[0].id)
  $('bcHide').onclick = () => { $('broadcastBox').hidden = true; try { localStorage.setItem('bc-off', j.items[0].id) } catch (e) {} }
  j.items.forEach(x => {
    const d = document.createElement('div'); d.className = 'item'
    const s = document.createElement('small'); s.textContent = new Date(x.created_at).toLocaleString('id-ID')
    const t = document.createElement('div'); t.textContent = x.message
    d.append(s, t); box.append(d)
  })
}
document.addEventListener('click', e => {
  if (!ME || ME.role === 'admin' || !e.target.closest('#b1,#b3,#bgAuto')) return
  if (!$('downCard').hidden) { e.preventDefault(); e.stopImmediatePropagation(); return toast($('downText').textContent, 'err') }
  if (ME.tokens > 0) return
  e.preventDefault(); e.stopImmediatePropagation()
  showPrices()
}, true)
function drawBubbles(box, items, mine) {
  const sig = box.dataset.sig, now = items.length ? String(items[items.length - 1].id) : '0'
  if (sig === now) return
  box.dataset.sig = now; box.innerHTML = ''
  items.forEach(m => chatBubble(box, m.body, m.from_admin === mine, m.created_at))
  box.scrollTop = box.scrollHeight
}
async function syncChat() {
  if (!ME || ME.role === 'admin') return
  const r = await fetch('/api/chat').catch(() => null)
  if (!r || !r.ok) return
  const { items } = await r.json()
  const last = items[items.length - 1]
  let seen = 0
  try { seen = Number(localStorage.getItem('cs-seen-' + ME.id)) || 0 } catch (e) {}
  if (!$('chatBox').hidden) {
    drawBubbles($('chatMsgs'), items, false)
    if (last) try { localStorage.setItem('cs-seen-' + ME.id, last.id) } catch (e) {}
    showDot(false)
  } else showDot(!!(last && last.from_admin && last.id > seen))
}
function openChat() { $('chatBox').hidden = false; document.querySelector('#chatBox .tpl').hidden = false; delete $('chatMsgs').dataset.sig; syncChat() }
document.querySelectorAll('.csOpen').forEach(b => { b.onclick = openChat })
function showDot(on) {
  document.querySelectorAll('.csDot').forEach(d => { d.hidden = !on })
  document.body.classList.toggle('unread', on)
}
// template langsung terkirim sekali tekan
document.querySelectorAll('.tpl button').forEach(b => { b.onclick = once(async () => {
  b.parentNode.hidden = true
  if (await chatSend($('chatMsgs'), { body: b.textContent })) return syncChat()
  b.parentNode.hidden = false
}) })
$('chatClose').onclick = () => { $('chatBox').hidden = true }
$('chatForm').onsubmit = once(async e => {
  e.preventDefault()
  const body = $('chatInput').value.trim()
  if (!body) return
  $('chatInput').value = ''
  if (!await chatSend($('chatMsgs'), { body })) { $('chatInput').value = body; return }
  syncChat()
})
let tick = 0
setInterval(() => { tick++; if (!document.hidden && (!$('chatBox').hidden || tick % 5 === 0)) syncChat() }, 4000)
/* tutorial animasi bersuara */
// layar tutorial disalin dari elemen asli halaman, jadi tampilannya ikut kalau halaman diubah
function copyOf(el, edit) {
  const c = el.cloneNode(true)
  c.hidden = false
  c.querySelectorAll('[hidden]').forEach(x => { if (!x.classList.contains('keep')) x.hidden = false })
  c.querySelectorAll('input').forEach(x => x.setAttribute('value', x.value = ''))
  c.querySelectorAll('.msg,.logbox,.hprice').forEach(x => x.remove())
  if (edit) edit(c)
  ;[c, ...c.querySelectorAll('[id]')].forEach(x => x.removeAttribute('id'))
  return c.outerHTML
}
const hit = (c, sel) => c.querySelector(sel).classList.add('thit')
const fill = (c, sel, v) => { const i = c.querySelector(sel); i.value = v; i.setAttribute('value', v) }
const modes = m => copyOf(document.querySelector('.modes'), c => { c.querySelectorAll('.mode').forEach(x => x.classList.remove('on', 'thit')); c.querySelector(m).classList.add('on', 'thit') })
const manual = (n, edit) => copyOf($('manualCard'), c => {
  c.querySelectorAll('.st').forEach(x => { x.classList.toggle('on', +x.dataset.s === n); x.classList.toggle('done', +x.dataset.s < n) })
  ;['p1', 'p2', 'p3'].forEach((id, k) => { if (k + 1 !== n) c.querySelector('#' + id).remove() })
  edit(c)
})
const result = (method, edit) => { const r = resultBlock({ email: method === 'manual' ? 'kamu@gmail.com' : 'akun.baru@contoh.com', orderId: 'CONTOH-123', planName: 'Prem', validUntil: 'tanggal aktif' }, method); edit(r); return '<div class="card">' + r.outerHTML + '</div>' }
const nav = n => '<div class="tnav">' + [...$('nav').children].map(x => '<span class="' + (x.dataset.n === n ? 'thit' : '') + '">' + x.innerHTML + '</span>').join('') + '</div>'
const app = (top, items) => '<div class="card"><small>Contoh tampilan ' + top + '</small>' + items + '</div>'
const SCENES = [
  ['Daftar akun', 'Tekan tombol Masuk atau Daftar di Beranda, lalu pilih tab Daftar. Isi nama, email, dan password minimal 6 karakter, lalu tekan tombol Daftar.', () => '<div class="modes"><span class="mode">Masuk</span><span class="mode on">Daftar</span></div><div class="card"><label>Nama</label><input value="Budi"><label>Email</label><input value="budi@gmail.com"><label>Password</label><input type="password" value="rahasia"><span class="primary thit">Daftar</span></div>'],
  ['Isi kredit', 'Kalau token masih nol, buka Daftar harga kredit di Beranda, lalu tekan Beli. Bayar lewat QRIS sesuai nominal yang tampil. Token masuk otomatis.', () => copyOf($('memberBox'), c => { c.querySelector('#tokCount').textContent = '0'; c.querySelector('#goAct').remove() }) + '<div class="card"><b>Daftar harga kredit</b><p class="hint">Pilih paket kredit</p><span class="primary thit">Beli</span></div>'],
  ['Buka menu Aktivasi', 'Setelah token masuk, tekan menu Aktivasi di bagian bawah layar.', () => copyOf($('memberBox'), c => { c.querySelector('#tokCount').textContent = '5' }) + nav('act')],
  ['Pilih mode Manual', 'Pilih Manual kalau mau mengaktifkan Prem di email kamu sendiri.', () => modes('#modeManual')],
  ['Isi email kamu', 'Ketik email Alight Motion kamu dengan benar, lalu tekan Kirim Magic Link. Tunggu sampai muncul tulisan link terkirim.', () => manual(1, c => { fill(c, '#em', 'kamu@gmail.com'); hit(c, '#b1') })],
  ['Salin link dari email', 'Buka Gmail. Cari email dari Alight Motion, cek juga folder spam. Tekan tahan tombol atau link di email, lalu pilih Salin alamat link. Jangan dibuka dulu.', () => app('Gmail', '<h2>Alight Motion</h2><p class="hint">Email berisi link untuk masuk.</p><span class="primary">Link masuk</span><div class="tmenu thit">Salin alamat link</div>')],
  ['Tempel dan verifikasi', 'Kembali ke halaman ini. Tempel link di kolom Link verifikasi, lalu tekan Verifikasi. Satu token terpakai.', () => manual(2, c => { c.querySelector('#w-em').textContent = 'kamu@gmail.com'; fill(c, '#lk', 'https://link-dari-email'); hit(c, '#b3') })],
  ['Prem aktif', 'Kalau berhasil, muncul tanda Prem sukses beserta masa berlakunya. Kalau gagal, token dikembalikan.', () => result('manual', r => r.querySelector('.kvs').classList.add('thit'))],
  ['Cara Otomatis', 'Belum punya akun? Pilih Otomatis, atur jumlah akun dengan tombol plus atau minus, lalu tekan Generate. Satu akun memakai satu token. Jangan tutup halaman.', () => modes('#modeAuto') + copyOf($('autoCard'), c => hit(c, '#bgAuto'))],
  ['Salin email akun', 'Setelah selesai, tekan Salin di samping email akun baru.', () => result('auto', r => r.querySelector('.field button').classList.add('thit'))],
  ['Login di Alight Motion', 'Buka aplikasi Alight Motion, masuk ke Akun Saya, pilih Masuk dengan Email. Masukkan email yang diaktifkan, lalu tekan Login. Untuk email sendiri, buka link login yang dikirim ke email.', () => app('aplikasi Alight Motion', '<h2>Masuk dengan Email</h2><input value="email yang diaktifkan"><span class="primary thit">Login</span>')],
  ['Cek riwayat', 'Akun yang berhasil bisa dilihat lagi lewat ikon Riwayat di bagian atas halaman.', () => copyOf(document.querySelector('.head'), c => { hit(c, '#histBtn'); c.querySelector('#adminBtn').remove(); c.querySelector('#logoutBtn').remove() })],
]
let tRun = 0
const tts = window.speechSynthesis
function stopTut() { tRun++; if (tts) tts.cancel(); $('tPlay').textContent = 'Putar tutorial'; $('tPlay').dataset.on = '' }
let tIdx = -1
function draw(i) {
  const [title, text, mock] = SCENES[tIdx = i]
  $('tBar').innerHTML = SCENES.map((x, k) => '<i class="' + (k <= i ? 'on' : '') + '"></i>').join('')
  $('tScene').innerHTML = '<b>' + (i + 1) + '. ' + title + '</b><p>' + text + '</p><div class="tscr" inert>' + mock() + '</div>'
  const scr = $('tScene').querySelector('.tscr'), t = scr.querySelector('.thit')
  if (t) scr.scrollTop = t.getBoundingClientRect().top - scr.getBoundingClientRect().top + scr.scrollTop - scr.clientHeight / 2
  $('tCount').textContent = (i + 1) + ' / ' + SCENES.length
  $('tPrev').disabled = i <= 0
  $('tNext').disabled = i >= SCENES.length - 1
  return [title, text]
}
function jump(d) {
  const i = Math.min(SCENES.length - 1, Math.max(0, tIdx + d))
  const playing = $('tPlay').dataset.on
  stopTut()
  if (!playing) return draw(i)
  $('tPlay').dataset.on = '1'; $('tPlay').textContent = 'Berhenti'
  scene(i, tRun)
}
$('tPrev').onclick = () => jump(-1)
$('tutDrop').ontoggle = () => { if (!$('tutDrop').open) stopTut() }
$('tNext').onclick = () => jump(1)
function scene(i, run) {
  if (run !== tRun) return
  if (i >= SCENES.length) return stopTut()
  const [title, text] = draw(i)
  const start = Date.now()
  let done = false
  const next = () => { if (done) return; done = true; setTimeout(() => scene(i + 1, run), Math.max(1500, 6000 - (Date.now() - start))) }
  if (tts) {
    const u = new SpeechSynthesisUtterance(title + '. ' + text)
    u.lang = 'id-ID'; u.rate = 1.02
    const v = tts.getVoices().find(x => x.lang.replace('_', '-').startsWith('id'))
    if (v) u.voice = v
    u.onend = u.onerror = next
    tts.speak(u)
    setTimeout(next, 25000)
  } else setTimeout(next, Math.max(6000, text.length * 70))
}
$('tPlay').onclick = () => {
  if ($('tPlay').dataset.on) return stopTut()
  stopTut(); $('tPlay').dataset.on = '1'; $('tPlay').textContent = 'Berhenti'
  scene(0, tRun)
}
/* tiga menu bawah */
const home = $('v-manual')
;[...home.children].forEach(el => {
  if (!el.dataset.t) el.dataset.t = el.matches('#downCard,#broadcastBox,#memberBox,#noTokenCard') || el.querySelector('#tut,.faq,#revList') ? 'home' : 'act'
})
home.prepend($('broadcastBox'))
function setTab(t) {
  showView('home'); document.body.dataset.tab = t
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.n === t))
  scrollTo({ top: 0, behavior: gerak() })
}
document.querySelectorAll('#nav button').forEach(b => { b.onclick = () => setTab(b.dataset.n) })
function line(parent, tag, text) { const el = document.createElement(tag); el.textContent = text; parent.append(el); return el }
function drawPacks(box, prices) {
  box.innerHTML = ''
  // harga per kredit dipakai untuk menandai paket paling hemat
  const harga = p => Number(String(p.price).replace(/\D/g, '')) * (/\d\s*(rb|ribu|k)\b/i.test(p.price) ? 1000 : 1)
  const satuan = p => harga(p) / p.credit
  const termurah = Math.min(...prices.map(satuan)), termahal = Math.max(...prices.map(satuan))
  prices.forEach(p => {
    const hemat = termahal > termurah && satuan(p) === termurah
    const d = document.createElement('div'); d.className = 'pack' + (hemat ? ' best' : '')
    if (hemat) line(d, 'em', 'Paling hemat')
    const kiri = line(d, 'div', ''); kiri.className = 'pinfo'
    line(kiri, 'b', p.credit + ' kredit')
    line(kiri, 'small', 'Rp' + Math.round(satuan(p)).toLocaleString('id-ID') + ' per kredit')
    const kanan = line(d, 'div', ''); kanan.className = 'pbuy'
    line(kanan, 'strong', p.price)
    const b = line(kanan, 'button', 'Beli'); b.type = 'button'
    b.onclick = once(async () => {
      if (!ME) return needLogin()
      // semua tombol Beli dikunci supaya tidak membuat dua tagihan sekaligus
      const semua = box.querySelectorAll('.pbuy button')
      semua.forEach(x => x.disabled = true); b.textContent = 'Memproses...'
      try { await bayar('create', p.credit) }
      finally { semua.forEach(x => x.disabled = false); b.textContent = 'Beli' }
    })
    box.append(d)
  })
  if (!prices.length) line(box, 'p', 'Harga belum diatur. Chat admin.')
}
// foto member kalau ada, kalau belum pakai ikon default
function avatarEl(parent, src) {
  const pp = line(parent, 'span', ''); pp.className = 'rpp'
  if (src?.startsWith('data:image/jpeg;base64,')) { const img = line(pp, 'img', ''); img.src = src; img.alt = '' }
  else pp.innerHTML = document.querySelector('.defpp').outerHTML
}
let boards = {}, period = 'week'
$('boardTabs').onclick = e => {
  const b = e.target.closest('button'); if (!b) return
  period = b.dataset.p
  for (const x of $('boardTabs').children) x.setAttribute('aria-pressed', x === b)
  renderBoard()
  loadBoard()
}
function renderBoard() {
  const box = $('boardList'); box.innerHTML = ''
  const list = boards[period] || []
  // rentang tanggal mengikuti WIB, sama seperti di server
  const now = new Date(Date.now() + 7 * 3600e3)
  const start = new Date(now)
  start.setUTCDate(period === 'week' ? now.getUTCDate() - (now.getUTCDay() + 6) % 7 : 1)
  const tgl = d => d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' })
  $('boardWhen').textContent = period === 'all' ? 'Sepanjang masa' : tgl(start) + ' sampai ' + tgl(now)
  if (boards[period] === undefined) box.innerHTML = '<i class="sk"></i>'.repeat(6)
  else if (!list.length) line(box, 'p', boards[period] === null ? 'Data belum tersedia. Coba lagi nanti.' : 'Belum ada aktivasi di periode ini.').className = 'hint'
  list.forEach((x, i) => {
    const d = line(box, 'div', ''); d.className = 'lrow'
    line(d, 'b', i + 1).className = 'rank r' + (i + 1)
    avatarEl(d, x.avatar)
    line(d, 'span', x.name || 'Member').className = 'lname'
    line(d, 'small', x.total.toLocaleString('id-ID') + ' aktivasi')
  })
}
// data diambil saat halaman dibuka, bukan setiap Beranda dimuat
async function loadBoard() {
  const p = period
  const r = await fetch('/api/me?board=' + p).catch(() => null)
  const j = r?.ok ? await r.json().catch(() => ({})) : {}
  boards[p] = j.board || null
  if (p === period) renderBoard()
}
function showBoard() {
  const open = location.hash === '#leaderboard'
  $('boardPage').hidden = !open
  document.body.style.overflow = open ? 'hidden' : ''
  if (open) { renderBoard(); loadBoard() }
}
$('boardBtn').onclick = () => { location.hash = 'leaderboard' }
$('boardBack').onclick = () => { history.replaceState(null, '', location.pathname + location.search); showBoard() }
addEventListener('hashchange', showBoard)
showBoard()
async function loadStatus() {
  const r = await fetch('/api/me?status=1').catch(() => null)
  const s = r?.ok ? (await r.json().catch(() => null))?.summary : null
  if (!s) { $('svOuts').textContent = 'Data belum tersedia'; return }
  const num = n => n.toLocaleString('id-ID')
  const when = t => new Date(t).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' }) + ' WIB'
  const el = (tag, text) => { const e = document.createElement(tag); e.textContent = text; return e }
  const enough = s.total >= 20 // di bawah ini persentasenya belum bisa dipercaya
  $('svChart').hidden = !s.total
  $('svRate').hidden = !enough
  $('svRate').textContent = enough ? num(Math.floor(s.success / s.total * 1000) / 10) + '%' : '-'
  $('svRateText').textContent = enough ? num(s.success) + ' dari ' + num(s.total) + ' percobaan' : 'Data belum cukup (' + s.total + ' percobaan)'
  $('svBars').replaceChildren(...s.days.map(d => {
    const i = el('i', ''), x = d.total ? d.success / d.total : null
    i.title = d.d + ': ' + (d.total ? d.success + '/' + d.total + ' berhasil' : 'belum ada percobaan')
    if (x !== null) { i.style.height = Math.max(10, x * 100) + '%'; i.style.background = x >= .9 ? 'var(--ok)' : x >= .7 ? 'var(--warn)' : 'var(--err)' }
    return i
  }))
  $('svFrom').textContent = s.days[0]?.d || ''
  $('svOuts').replaceChildren(...s.outages.map(o => {
    const d = el('div', o.message)
    d.append(el('span', when(o.started_at) + (o.ended_at ? ' · selesai setelah ' + Math.max(1, Math.round((Date.parse(o.ended_at) - Date.parse(o.started_at)) / 60000)) + ' menit' : ' · masih berlangsung')))
    return d
  }))
  if (!s.outages.length) $('svOuts').textContent = 'Belum ada gangguan tercatat.'
}
loadStatus()
function renderExtra(j) {
  $('st-status').textContent = j.status?.down ? 'Gangguan' : 'Normal'
  $('st-status').style.color = j.status?.down ? 'var(--err)' : 'var(--ok)'
  if (ME) {
  $('downCard').hidden = !j.status?.down
  $('downText').textContent = j.status?.message || ''
  $('pName').textContent = ME.name || '(tanpa nama)'
  $('pMail').textContent = ME.email || ''
  $('pCred').textContent = ME.role === 'admin' ? '∞' : ME.tokens
  $('pRole').textContent = ME.role === 'admin' ? 'Admin' : 'Member'
  if (document.activeElement !== $('pNm') && !$('pNm').value) $('pNm').value = ME.name || ''
  if (ME.avatar) { $('pp').src = ME.avatar; $('pp').hidden = false }
  }
  drawPacks($('homeList'), j.prices)
  $('revList').innerHTML = ''
  j.reviews.forEach(r => {
    const d = document.createElement('div'); d.className = 'item'
    const top = line(d, 'div', ''); top.className = 'row'
    avatarEl(top, r.users?.avatar)
    const who = line(top, 'div', ''); who.style.minWidth = '0'
    line(who, 'b', r.users?.name || 'Member'); line(who, 'div', '★'.repeat(r.stars) + '☆'.repeat(5 - r.stars)).style.color = 'var(--warn)'
    line(d, 'div', r.body).style.marginTop = '8px'
    $('revList').append(d)
  })
  if (!j.reviews.length) line($('revList'), 'p', 'Belum ada ulasan. Jadilah yang pertama dari menu Profil.')
}
const reviewKey = () => 'am-reviewed-' + ME?.id
function askReview() {
  if (!ME || ME.role === 'admin') return
  try { if (localStorage.getItem(reviewKey())) return } catch {}
  const d = document.createElement('div'); d.className = 'guidebox'
  line(d, 'b', 'Aktivasinya lancar?')
  line(d, 'p', 'Bantu member lain dengan ulasan singkat.').className = 'hint'
  const b = line(d, 'button', 'Beri ulasan'); b.type = 'button'; b.className = 'primary'
  b.onclick = () => {
    setTab('me')
    const r = $('stars').closest('details')
    if (!r.open) r.querySelector('summary').click()
    setTimeout(() => r.scrollIntoView({ behavior: gerak(), block: 'center' }), 300)
  }
  $('resultBox').append(d)
}
async function saveMe(body, ok) {
  const r = await fetch('/api/me', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
  const j = r ? await r.json().catch(() => ({})) : {}
  toast(r && r.ok ? ok : j.message || 'Gagal menyimpan', r && r.ok ? 'ok' : 'err')
  if (r && r.ok) loadMe()
  return !!r?.ok
}
let avatar = '', stars = 0
$('ppFile').onchange = () => {
  const f = $('ppFile').files[0]; if (!f) return
  const img = new Image()
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = c.height = 160
    const m = Math.min(img.width, img.height)
    c.getContext('2d').drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, 160, 160)
    avatar = c.toDataURL('image/jpeg', .8); $('pp').src = avatar; $('pp').hidden = false
    URL.revokeObjectURL(img.src)
    if ((ME?.name || '').length >= 2) saveMe({ action: 'profile', name: ME.name, avatar }, 'Foto profil disimpan')
    else toast('Isi nama di Edit profil, lalu tekan Simpan profil')
  }
  img.src = URL.createObjectURL(f)
}
$('pSave').onclick = once(() => saveMe({ action: 'profile', name: $('pNm').value, avatar }, 'Profil disimpan'))
$('pPw').onclick = once(() => saveMe({ action: 'password', old: $('pOld').value, password: $('pNew').value }, 'Password diganti'))
document.querySelectorAll('#stars button').forEach(b => { b.onclick = () => {
  stars = Number(b.dataset.s)
  document.querySelectorAll('#stars button').forEach(x => x.classList.toggle('on', Number(x.dataset.s) <= stars))
} })
$('rvSend').onclick = once(async () => {
  if (await saveMe({ action: 'review', stars, body: $('rvText').value }, 'Terima kasih atas ulasannya')) try { localStorage.setItem(reviewKey(), '1') } catch {}
})
setTab('home')
$('pOut').onclick = () => $('logoutBtn').click()
$('adminBtn').onclick = () => { location.href = '/admin' }
$('logoutBtn').onclick = async () => {
  await fetch('/api/logout', { method: 'POST' }).catch(() => {})
  location.replace('/')
}
setMode('manual'); showStep(1); renderStats(); renderHistory()
loadMe().finally(() => document.documentElement.classList.remove('booting')); loadBroadcasts()

// HP dengan RAM kecil ditawari mode ringan, sekali saja (deviceMemory cuma ada di browser berbasis Chromium)
setTimeout(async () => {
  try {
    if (!(navigator.deviceMemory <= 2) || $('liteSw').checked || $('dlg') || !$('payBox').hidden || localStorage.getItem('am-lite-asked')) return
    localStorage.setItem('am-lite-asked', '1')
  } catch { return }
  if (await ask('HP kamu RAM-nya kecil. Nyalakan mode ringan biar tidak patah-patah?', { ok: 'Nyalakan', cancel: 'Nanti' })) { $('liteSw').checked = true; $('liteSw').onchange() }
}, 4000)
