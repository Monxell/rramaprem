/* toast dan dialog custom, pengganti alert/confirm/prompt bawaan browser */
(() => {
  const css = document.createElement('style')
  css.textContent = `
#toasts{position:fixed;left:12px;right:12px;top:calc(12px + env(safe-area-inset-top,0px));margin:auto;max-width:416px;display:flex;flex-direction:column;gap:8px;z-index:1200;pointer-events:none}
.toast{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:18px;background:var(--card);color:var(--ink);border:1px solid var(--line);box-shadow:0 12px 32px rgba(0,0,0,.35);font:600 13px/1.4 var(--ui);animation:tIn .3s cubic-bezier(.2,.8,.2,1) both;transition:opacity .25s,transform .25s}
.toast.out{opacity:0;transform:translateY(-8px)}
.toast i{width:30px;height:30px;border-radius:10px;flex:none;display:grid;place-items:center;background:var(--warn);color:#0a0a0e}
.toast.ok i{background:var(--ok)}
.toast.err i{background:var(--err)}
.toast svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round}
#dlg{position:fixed;inset:0;z-index:40;display:grid;place-items:center;padding:24px;background:rgba(0,0,0,.6)}
#dlg form{width:100%;max-width:340px;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:24px;padding:20px;animation:tIn .25s both}
#dlg p{margin:0 0 16px;font:700 15px/1.45 var(--ui)}
#dlg input{width:100%;margin:0 0 14px;background:var(--card2);border:1px solid var(--line);border-radius:14px;padding:13px 14px;color:var(--ink);font:500 14px var(--mono);outline:none}
#dlg div{display:flex;gap:8px}
#dlg button{flex:1;border:1px solid var(--line);border-radius:14px;padding:12px;background:var(--card2);color:var(--ink);font:700 14px var(--ui);cursor:pointer}
#dlg button[type=submit]{background:var(--white);color:var(--on);border-color:var(--white)}
@keyframes tIn{from{opacity:0;transform:translateY(-10px)}}`
  document.head.append(css)

  const ICON = { ok: 'M5 12l5 5 9-10', err: 'M6 6l12 12M18 6L6 18', info: 'M12 8v5M12 17h.01' }
  // cegah kirim dobel: tombol dikunci sampai prosesnya selesai
  window.once = fn => {
    let running = false
    return async e => {
      e?.preventDefault()
      if (running) return
      running = true
      const b = e?.submitter || e?.currentTarget?.closest?.('button')
      if (b) b.disabled = true
      try { await fn(e) } finally { running = false; if (b) b.disabled = false }
    }
  }

  window.toast = (message, type = 'info') => {
    let box = document.getElementById('toasts')
    if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('aria-live', 'polite'); document.body.append(box) }
    const t = document.createElement('div')
    t.className = 'toast ' + type
    t.innerHTML = '<i><svg viewBox="0 0 24 24"><path d="' + ICON[type] + '"/></svg></i><span></span>'
    t.lastChild.textContent = message
    box.append(t)
    while (box.children.length > 3) box.firstChild.remove()
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 250) }, 3200)
  }

  /* hasil: true / teks input jika disetujui, null jika batal */
  window.ask = (message, { input, ok = 'OK', cancel = 'Batal' } = {}) => new Promise(done => {
    document.getElementById('dlg')?.remove()
    const d = document.createElement('div')
    d.id = 'dlg'
    d.setAttribute('role', 'dialog')
    d.innerHTML = '<form><p></p>' + (input ? '<input autocomplete="off">' : '') + '<div>' + (cancel ? '<button type="button"></button>' : '') + '<button type="submit"></button></div></form>'
    d.querySelector('p').textContent = message
    const field = d.querySelector('input'), yes = d.querySelector('[type=submit]'), no = d.querySelector('[type=button]')
    yes.textContent = ok
    const close = value => { d.remove(); done(value) }
    if (no) { no.textContent = cancel; no.onclick = () => close(null) }
    if (field) field.type = input
    d.querySelector('form').onsubmit = e => { e.preventDefault(); close(field ? field.value : true) }
    d.onkeydown = e => { if (e.key === 'Escape') close(null) }
    document.body.append(d)
    ;(field || yes).focus()
  })
})()

// gelembung chat: isi pesan + jam (tanggal ikut kalau bukan hari ini)
window.chatBubble = (list, text, me, at) => {
  const d = document.createElement('div'), t = document.createElement('small')
  d.className = 'bub' + (me ? ' me' : '')
  d.textContent = text
  t.className = 'jam'
  if (at) {
    const w = new Date(at), jam = w.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    t.textContent = w.toDateString() === new Date().toDateString() ? jam : w.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) + ', ' + jam
  } else t.textContent = 'Mengirim...'
  d.append(t); list.append(d); list.scrollTop = list.scrollHeight
  return d
}
// kirim pesan dengan gelembung sementara; dibuang lagi kalau gagal
window.chatSend = async (list, data) => {
  const d = chatBubble(list, data.body, true)
  const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }).catch(() => null)
  if (r && r.ok) { d.lastChild.textContent = 'Terkirim'; return true }
  d.remove()
  const j = r ? await r.json().catch(() => ({})) : {}
  toast(j.message || 'Pesan gagal dikirim', 'err')
  return false
}
