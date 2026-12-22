const { sb, requireUser, json } = require('../lib/core')

module.exports = async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { ok: false, message: 'Method tidak diizinkan' })
  try {
    const u = await requireUser(req, res)
    if (!u) return
    if (u.role === 'admin') return json(res, 200, { ok: true, tokens: null })
    const left = await sb('/rest/v1/rpc/consume_token', { method: 'POST', body: { uid: u.id } })
    if (left === null || left === undefined) {
      return json(res, 402, { ok: false, message: 'Token kamu habis. Isi token dulu lewat WA admin 087797745709.' })
    }
    json(res, 200, { ok: true, tokens: left })
  } catch (e) { json(res, 500, { ok: false, message: e.message }) }
}
