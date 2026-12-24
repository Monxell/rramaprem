const { sb, logToken, logAdmin, requireAdmin, hashPassword, json } = require('../../lib/core')

module.exports = async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { ok: false, message: 'Method tidak diizinkan' })
  try {
    const admin = await requireAdmin(req, res)
    if (!admin) return
    const id = String(req.body?.id || '')
    const action = req.body?.action
    const amount = Math.floor(Number(req.body?.amount) || 0)
    if (!/^[0-9a-f-]{36}$/i.test(id)) return json(res, 400, { ok: false, message: 'ID tidak valid' })
    const target = (await sb(`/rest/v1/users?id=eq.${id}&select=id,email,role,tokens`))[0]
    if (!target) return json(res, 404, { ok: false, message: 'Member tidak ditemukan' })

    if (action === 'reset') {
      const password = String(req.body?.password || '')
      if (password.length < 6) return json(res, 400, { ok: false, message: 'Password minimal 6 karakter' })
      await sb(`/rest/v1/users?id=eq.${id}`, { method: 'PATCH', body: { password_hash: hashPassword(password) } })
      await logAdmin(admin.id, `Reset password ${target.email}`)
      return json(res, 200, { ok: true })
    }
    if (action === 'ban' || action === 'unban') {
      if (target.role === 'admin') return json(res, 400, { ok: false, message: 'Admin tidak bisa dibanned' })
      await sb(`/rest/v1/users?id=eq.${id}`, { method: 'PATCH', body: { banned: action === 'ban' } })
      await logAdmin(admin.id, `${action === 'ban' ? 'Ban' : 'Unban'} ${target.email}`)
      return json(res, 200, { ok: true })
    }
    if (action === 'add' || action === 'sub') {
      if (amount <= 0) return json(res, 400, { ok: false, message: 'Jumlah harus lebih dari 0' })
      const tokens = await sb('/rest/v1/rpc/add_tokens', { method: 'POST', body: { uid: id, delta: action === 'add' ? amount : -amount } })
      if (tokens !== target.tokens) await logToken(id, tokens - target.tokens, tokens, action === 'add' ? 'Ditambah admin' : 'Dikurangi admin')
      await logAdmin(admin.id, `${action === 'add' ? 'Tambah' : 'Kurangi'} token ${target.email}: ${target.tokens} jadi ${tokens}`)
      return json(res, 200, { ok: true, tokens })
    }
    json(res, 400, { ok: false, message: 'Aksi tidak dikenal' })
  } catch (e) { json(res, 500, { ok: false, message: e.message }) }
}
