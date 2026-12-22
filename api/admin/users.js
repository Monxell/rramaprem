const { sb, requireAdmin, json } = require('../../lib/core')

module.exports = async (req, res) => {
  try {
    const admin = await requireAdmin(req, res)
    if (!admin) return
    const items = await sb('/rest/v1/users?select=id,email,role,tokens,banned,created_at&order=created_at.desc')
    json(res, 200, { ok: true, items })
  } catch (e) { json(res, 500, { ok: false, message: e.message }) }
}
