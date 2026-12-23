const crypto = require('crypto')
const { sb, currentUser, json, ip, tooMany, hit } = require('../lib/core')

const UUID = /^[0-9a-f-]{36}$/i
const mac = id => crypto.createHmac('sha256', process.env.SESSION_SECRET).update('guest:' + id).digest('hex')

// identitas tamu (belum login): cookie bertanda tangan
function guestId(req, res) {
  const m = (req.headers.cookie || '').match(/rr_guest=([0-9a-f-]{36})\.([0-9a-f]{64})/)
  if (m && crypto.timingSafeEqual(Buffer.from(m[2]), Buffer.from(mac(m[1])))) return m[1]
  const id = crypto.randomUUID()
  res.setHeader('Set-Cookie', `rr_guest=${id}.${mac(id)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000`)
  return id
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  try {
    const post = req.method === 'POST'
    const asGuest = post ? req.body?.guest : req.query.guest
    const u = asGuest ? null : await currentUser(req)
    if (!asGuest && (!u || u.banned)) return json(res, 401, { ok: false, message: 'Belum login' })
    const isAdmin = u?.role === 'admin'

    // kolom pemilik percakapan: user_id (member) atau guest_id (tamu)
    let col = 'user_id', id = u?.id
    if (asGuest) { col = 'guest_id'; id = guestId(req, res) }
    if (isAdmin) {
      const t = String((post ? req.body?.user : req.query.user) || '')
      col = t.startsWith('g:') ? 'guest_id' : 'user_id'
      id = t.replace(/^g:/, '')
      if (id && !UUID.test(id)) return json(res, 400, { ok: false, message: 'ID tidak valid' })
    }

    if (post) {
      const body = String(req.body?.body || '').trim()
      if (!id || !body || body.length > 500) return json(res, 400, { ok: false, message: 'Pesan kosong atau lebih dari 500 karakter' })
      const row = { [col]: id, from_admin: isAdmin, body }
      if (asGuest) {
        row.guest_email = String(req.body?.email || '').trim().toLowerCase().slice(0, 100)
        if (!row.guest_email.includes('@')) return json(res, 400, { ok: false, message: 'Isi email dulu' })
        // batas anti spam untuk tamu
        const since = new Date(Date.now() - 3600000).toISOString()
        const recent = await sb(`/rest/v1/messages?user_id=is.null&from_admin=eq.false&created_at=gte.${since}&select=guest_id&limit=500`)
        const key = 'chat:' + ip(req)
        if (recent.length >= 500 || recent.filter(m => m.guest_id === id).length >= 15 || await tooMany(key, 30, 60)) {
          return json(res, 429, { ok: false, message: 'Terlalu banyak pesan, coba lagi nanti' })
        }
      }
      if (asGuest) await hit('chat:' + ip(req))
      await sb('/rest/v1/messages', { method: 'POST', body: row })
      // balasan otomatis pertanyaan harga; kalau gagal, pesan user tetap terkirim
      if (!isAdmin && body.toLowerCase() === 'berapa harga kredit?') {
        try {
          const [s] = await sb('/rest/v1/settings?key=eq.prices&select=value')
          if (s?.value?.length) {
            const text = 'Harga kredit:\n' + s.value.map(p => `• ${p.credit} kredit: ${p.price}`).join('\n') + '\n(balasan otomatis)'
            await sb('/rest/v1/messages', { method: 'POST', body: { [col]: id, from_admin: true, body: text.slice(0, 500) } })
          }
        } catch (e) { console.error('balasan otomatis gagal:', e.message) }
      }
      return json(res, 200, { ok: true })
    }

    if (id) {
      const rows = await sb(`/rest/v1/messages?${col}=eq.${id}&select=id,from_admin,body,created_at&order=id.desc&limit=100`)
      return json(res, 200, { ok: true, items: rows.reverse() })
    }

    const rows = await sb('/rest/v1/messages?select=user_id,guest_id,guest_email,from_admin,body,created_at,users(email)&order=id.desc&limit=1000')
    const map = new Map()
    for (const m of rows) {
      const key = m.user_id || 'g:' + m.guest_id
      if (!map.has(key)) map.set(key, { id: key, email: m.users?.email, from_admin: m.from_admin, body: m.body, created_at: m.created_at })
      const t = map.get(key)
      if (!t.email && m.guest_email) t.email = 'Tamu: ' + m.guest_email
    }
    json(res, 200, { ok: true, threads: [...map.values()] })
  } catch (e) { json(res, 500, { ok: false, message: e.message }) }
}
