const { sb, verifyPassword, setSession, json, ip, tooMany, hit } = require('../lib/core')

module.exports = async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { ok: false, message: 'Method tidak diizinkan' })
  const email = String(req.body?.email || '').trim().toLowerCase()
  const password = String(req.body?.password || '')
  try {
    const key = `login:${ip(req)}:${email}`
    if (await tooMany(key, 5, 15)) return json(res, 429, { ok: false, message: 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.' })
    const rows = await sb(`/rest/v1/users?email=eq.${encodeURIComponent(email)}&select=id,email,role,tokens,banned,password_hash`)
    const u = rows[0]
    if (!u || !verifyPassword(password, u.password_hash)) {
      await hit(key)
      return json(res, 401, { ok: false, message: 'Email atau password salah' })
    }
    if (u.banned) return json(res, 403, { ok: false, message: 'Akun kamu dibanned. Hubungi admin via WA 087797745709.' })
    setSession(res, u.id)
    const { password_hash, ...user } = u
    json(res, 200, { ok: true, user })
  } catch (e) { json(res, 500, { ok: false, message: e.message }) }
}
