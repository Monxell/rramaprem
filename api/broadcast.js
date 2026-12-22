const { sb, requireUser, json } = require('../lib/core')

module.exports = async (req, res) => {
  try {
    const u = await requireUser(req, res)
    if (!u) return
    const items = await sb('/rest/v1/broadcasts?select=id,message,created_at&order=created_at.desc&limit=5')
    json(res, 200, { ok: true, items })
  } catch (e) { json(res, 500, { ok: false, message: e.message }) }
}
