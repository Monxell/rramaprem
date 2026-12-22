const { sb, requireAdmin, json } = require('../../lib/core')

module.exports = async (req, res) => {
  try {
    const admin = await requireAdmin(req, res)
    if (!admin) return
    if (req.method === 'GET') {
      const items = await sb('/rest/v1/broadcasts?select=id,message,created_at&order=created_at.desc&limit=20')
      return json(res, 200, { ok: true, items })
    }
    if (req.method !== 'POST') return json(res, 405, { ok: false, message: 'Method tidak diizinkan' })
    const message = String(req.body?.message || '').trim()
    if (!message) return json(res, 400, { ok: false, message: 'Pesan kosong' })
    if (message.length > 500) return json(res, 400, { ok: false, message: 'Maksimal 500 karakter' })
    await sb('/rest/v1/broadcasts', { method: 'POST', body: { message, created_by: admin.id } })
    json(res, 200, { ok: true })
  } catch (e) { json(res, 500, { ok: false, message: e.message }) }
}
