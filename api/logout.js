const { clearSession, json } = require('../lib/core')

module.exports = async (req, res) => {
  clearSession(res)
  json(res, 200, { ok: true })
}
