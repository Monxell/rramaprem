const fs = require('fs')
const path = require('path')
const { sb, currentUser, requireAdmin, json } = require('../../lib/core')

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  try {
    // /admin: HTML hanya dikirim kalau yang membuka benar-benar admin
    if (req.query.page) {
      const u = await currentUser(req)
      if (!u || u.banned || u.role !== 'admin') {
        res.writeHead(302, { Location: u ? '/' : '/login.html' })
        return res.end()
      }
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      return res.status(200).send(fs.readFileSync(path.join(process.cwd(), 'lib/admin.html'), 'utf8'))
    }
    const admin = await requireAdmin(req, res)
    if (!admin) return
    const items = await sb('/rest/v1/users?select=id,name,email,role,tokens,banned,created_at&order=created_at.desc')
    let stats = null
    try { stats = await sb('/rest/v1/rpc/admin_stats', { method: 'POST', body: {} }) } catch (e) { console.error(e.message) }
    json(res, 200, { ok: true, items, stats })
  } catch (e) { json(res, 500, { ok: false, message: e.message }) }
}
