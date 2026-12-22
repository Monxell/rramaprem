const { sb, getStatus, logToken, requireUser, json } = require('../lib/core')

// token hanya dipotong dan dikembalikan di sini, tidak pernah atas permintaan browser
const PATHS = { 'verify-link': j => j.ok && j.premiumActive, 'am/generate': j => j.ok && j.success }

module.exports = async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { ok: false, message: 'Method tidak diizinkan' })
  try {
    const u = await requireUser(req, res)
    if (!u) return
    const { path, data } = req.body || {}
    if (!Object.hasOwn(PATHS, path)) return json(res, 400, { ok: false, message: 'Aksi tidak dikenal' })
    const admin = u.role === 'admin'
    let tokens = null
    if (!admin) {
      const status = await getStatus()
      if (status.down) return json(res, 503, { ok: false, message: status.message })
      tokens = await sb('/rest/v1/rpc/consume_token', { method: 'POST', body: { uid: u.id } })
      if (tokens === null || tokens === undefined) return json(res, 402, { ok: false, message: 'Token kamu habis. Isi token dulu lewat WA admin 087797745709.' })
      await logToken(u.id, -1, tokens, 'Dipakai aktivasi')
    }
    let j, good = false
    try {
      const r = await fetch('https://' + req.headers.host + '/api/proxy?path=' + path, {
        method: 'POST', headers: { 'content-type': 'application/json', cookie: req.headers.cookie || '' },
        body: JSON.stringify(data || {}), signal: AbortSignal.timeout(50000)
      })
      j = await r.json()
      good = !!PATHS[path](j)
    } catch (e) { console.error(e.message); j = { ok: false, message: 'server aktivasi gak nyambung' } }
    if (good) await sb('/rest/v1/activations', { method: 'POST', body: { user_id: u.id } }).catch(e => console.error(e.message))
    else if (!admin) {
      try {
        tokens = await sb('/rest/v1/rpc/add_tokens', { method: 'POST', body: { uid: u.id, delta: 1 } })
        await logToken(u.id, 1, tokens, 'Dikembalikan (aktivasi gagal)')
      } catch (e) { console.error('refund gagal', u.id, e.message) }
    }
    json(res, 200, { ...j, tokens })
  } catch (e) { json(res, 500, { ok: false, message: e.message }) }
}
