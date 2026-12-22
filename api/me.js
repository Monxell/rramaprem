const { requireUser, json } = require('../lib/core')

module.exports = async (req, res) => {
  try {
    const u = await requireUser(req, res)
    if (!u) return
    json(res, 200, { ok: true, user: u })
  } catch (e) { json(res, 500, { ok: false, message: e.message }) }
}
