const $ = id => document.getElementById(id)
const MIN = 20 // di bawah ini persentasenya belum bisa dipercaya, jadi tidak ditampilkan
const pct = (a, b) => (Math.floor(a / b * 1000) / 10).toLocaleString('id-ID') + '%'
const when = t => new Date(t).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' }) + ' WIB'
const add = (box, tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; box.append(e); return e }

async function load() {
  const r = await fetch('/api/me?status=1').catch(() => null)
  const j = r?.ok ? await r.json().catch(() => null) : null
  if (!j) { $('now').textContent = 'Status tidak bisa dimuat'; return }
  const down = !!j.status.down
  $('now').textContent = down ? 'Aktivasi sedang gangguan' : 'Aktivasi berjalan normal'
  $('now').style.color = down ? 'var(--err)' : 'var(--ok)'
  $('nowText').textContent = down ? j.status.message || '' : ''
  const s = j.summary
  if (!s) { $('rateText').textContent = 'Data belum tersedia'; $('outs').textContent = 'Data belum tersedia'; return }
  $('rate').textContent = s.total >= MIN ? pct(s.success, s.total) : '-'
  $('rateText').textContent = s.total >= MIN ? s.success.toLocaleString('id-ID') + ' dari ' + s.total.toLocaleString('id-ID') + ' percobaan' : 'Data belum cukup (' + s.total + ' percobaan)'
  $('bars').replaceChildren()
  for (const d of s.days) {
    const i = add($('bars'), 'i', ''), x = d.total ? d.success / d.total : null
    i.title = d.d + ': ' + (d.total ? d.success + '/' + d.total + ' berhasil' : 'belum ada percobaan')
    if (x === null) continue
    i.style.height = Math.max(10, x * 100) + '%'
    i.style.background = x >= .9 ? 'var(--ok)' : x >= .7 ? 'var(--warn)' : 'var(--err)'
  }
  $('from').textContent = s.days[0].d
  $('outs').replaceChildren()
  if (!s.outages.length) add($('outs'), 'small', 'Belum ada gangguan tercatat.')
  for (const o of s.outages) {
    const d = add($('outs'), 'div', '', 'out')
    add(d, 'div', o.message)
    add(d, 'small', when(o.started_at) + (o.ended_at ? ' · selesai setelah ' + Math.max(1, Math.round((Date.parse(o.ended_at) - Date.parse(o.started_at)) / 60000)) + ' menit' : ' · masih berlangsung'))
  }
}
load()
