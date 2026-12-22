const { sb, requireUser, json } = require('../lib/core')

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  try {
    const u = await requireUser(req, res)
    if (!u) return
    const isAdmin = u.role === 'admin'
    const target = isAdmin ? String((req.method === 'POST' ? req.body?.user : req.query.user) || '') : u.id
    if (target && !/^[0-9a-f-]{36}$/i.test(target)) return json(res, 400, { ok: false, message: 'ID tidak valid' })

    if (req.method === 'POST') {
      const body = String(req.body?.body || '').trim()
      if (!target || !body || body.length > 500) return json(res, 400, { ok: false, message: 'Pesan kosong atau lebih dari 500 karakter' })
      await sb('/rest/v1/messages', { method: 'POST', body: { user_id: target, from_admin: isAdmin, body } })
      return json(res, 200, { ok: true })
    }

    if (target) {
      const rows = await sb(`/rest/v1/messages?user_id=eq.${target}&select=id,from_admin,body,created_at&order=id.desc&limit=100`)
      return json(res, 200, { ok: true, items: rows.reverse() })
    }

    // admin tanpa ?user: daftar percakapan, pesan terakhir per member
    const rows = await sb('/rest/v1/messages?select=user_id,from_admin,body,created_at,users(email)&order=id.desc&limit=1000')
    const seen = new Set()
    const threads = rows.filter(m => !seen.has(m.user_id) && seen.add(m.user_id))
    json(res, 200, { ok: true, threads })
  } catch (e) { json(res, 500, { ok: false, message: e.message }) }
}
