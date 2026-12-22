const { sb, hashPassword, setSession, json } = require('../lib/core')

module.exports = async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { ok: false, message: 'Method tidak diizinkan' })
  const email = String(req.body?.email || '').trim().toLowerCase()
  const password = String(req.body?.password || '')
  const name = String(req.body?.name || '').trim().slice(0, 50)
  if (name.length < 2) return json(res, 400, { ok: false, message: 'Isi nama dulu' })
  if (!email.includes('@')) return json(res, 400, { ok: false, message: 'Email tidak valid' })
  if (password.length < 6) return json(res, 400, { ok: false, message: 'Password minimal 6 karakter' })
  try {
    const exist = await sb(`/rest/v1/users?email=eq.${encodeURIComponent(email)}&select=id`)
    if (exist.length) return json(res, 409, { ok: false, message: 'Email sudah terdaftar' })
    const rows = await sb('/rest/v1/users?select=id,email,role,tokens,banned', {
      method: 'POST', prefer: 'return=representation',
      body: { name, email, password_hash: hashPassword(password) }
    })
    setSession(res, rows[0].id)
    json(res, 200, { ok: true, user: rows[0] })
  } catch (e) { json(res, 500, { ok: false, message: e.message }) }
}
