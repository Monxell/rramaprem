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
    // riwayat top up: pembayaran QRIS lunas digabung dengan tambahan manual dari admin
    if (req.query.topups) {
      const [paid, manual] = await Promise.all([
        sb('/rest/v1/payments?status=eq.paid&select=credit,total,paid_at,users(name,email)&order=paid_at.desc&limit=50'),
        sb(`/rest/v1/token_logs?reason=eq.${encodeURIComponent('Ditambah admin')}&select=delta,created_at,users(name,email)&order=id.desc&limit=50`)
      ])
      const topups = [
        ...paid.map(p => ({ user: p.users, credit: p.credit, total: p.total, at: p.paid_at })),
        ...manual.map(l => ({ user: l.users, credit: l.delta, total: null, at: l.created_at }))
      ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 50)
      return json(res, 200, { ok: true, topups })
    }
    if (req.query.audit) {
      const logs = await sb('/rest/v1/admin_logs?select=action,created_at,users(email)&order=id.desc&limit=50')
      return json(res, 200, { ok: true, logs })
    }
    const h = String(req.query.history || '')
    if (h) {
      if (!/^[0-9a-f-]{36}$/i.test(h)) return json(res, 400, { ok: false, message: 'ID tidak valid' })
      const logs = await sb(`/rest/v1/token_logs?user_id=eq.${h}&select=delta,balance,reason,created_at&order=id.desc&limit=30`)
      return json(res, 200, { ok: true, logs })
    }
    // cari akun hasil aktivasi lewat email akun atau order ID
    const q = String(req.query.find || '').replace(/[^A-Za-z0-9@._+-]/g, '').slice(0, 100)
    if (req.query.find !== undefined) {
      if (q.length < 3) return json(res, 400, { ok: false, message: 'Ketik minimal 3 karakter' })
      const like = encodeURIComponent('*' + q + '*')
      const found = await sb(`/rest/v1/account_history?or=(email.ilike.${like},order_id.ilike.${like})&select=email,order_id,valid_until,method,created_at,users(name,email)&order=id.desc&limit=30`)
      return json(res, 200, { ok: true, found })
    }
    const items = await sb('/rest/v1/users?select=id,name,email,role,tokens,banned,created_at&order=created_at.desc')
    let stats = null
    try { stats = await sb('/rest/v1/rpc/admin_stats', { method: 'POST', body: {} }) } catch (e) { console.error(e.message) }
    json(res, 200, { ok: true, items, stats })
  } catch (e) { json(res, 500, { ok: false, message: e.message }) }
}
