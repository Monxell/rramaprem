const { sb, logToken, requireUser, json } = require('../lib/core')

module.exports = async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { ok: false, message: 'Method tidak diizinkan' })
  try {
    const u = await requireUser(req, res)
    if (!u) return
    await sb('/rest/v1/rpc/remove_last_activation', { method: 'POST', body: { uid: u.id } }).catch(e => console.error(e.message))
    if (u.role === 'admin') return json(res, 200, { ok: true })
    const tokens = await sb('/rest/v1/rpc/add_tokens', { method: 'POST', body: { uid: u.id, delta: 1 } })
    await logToken(u.id, 1, tokens, 'Dikembalikan (aktivasi gagal)')
    json(res, 200, { ok: true, tokens })
  } catch (e) { json(res, 500, { ok: false, message: e.message }) }
}
