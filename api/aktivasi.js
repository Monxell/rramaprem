const { internalKey, sb, getStatus, logToken, requireUser, json, tooMany, hit } = require('../lib/core')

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
    let tokens = null, used
    if (!admin) {
      const status = await getStatus()
      if (status.down) return json(res, 503, { ok: false, message: status.message })
      // maksimal 10 percobaan per 5 menit; dicatat dulu supaya request barengan ikut terhitung
      const key = `aktivasi:${u.id}`
      await hit(key)
      if (await tooMany(key, 11, 5)) return json(res, 429, { ok: false, stop: true, message: 'Terlalu banyak percobaan. Tunggu 5 menit, token kamu aman.' })
      tokens = await sb('/rest/v1/rpc/consume_token', { method: 'POST', body: { uid: u.id } })
      if (tokens === null || tokens === undefined) return json(res, 402, { ok: false, message: 'Token kamu habis. Beli kredit lewat QRIS di Beranda.' })
      used = logToken(u.id, -1, tokens, 'Dipakai aktivasi') // dicatat sambil proxy berjalan
    }
    let j, good = false
    try {
      const r = await fetch('https://' + req.headers.host + '/api/proxy?path=' + path, {
        method: 'POST', headers: { 'content-type': 'application/json', cookie: req.headers.cookie || '', 'x-internal': internalKey() },
        body: JSON.stringify(data || {}), signal: AbortSignal.timeout(50000)
      })
      j = await r.json()
      good = !!PATHS[path](j)
    } catch (e) { console.error(e.message); j = { ok: false, message: 'server aktivasi gak nyambung' } }
    await used
    // untuk persentase di halaman status; gagal mencatat tidak membatalkan aktivasi
    await sb('/rest/v1/attempts', { method: 'POST', body: { ok: good } }).catch(e => console.error(e.message))
    if (good) {
      // simpan akunnya; gagal menyimpan tidak membatalkan aktivasi
      const a = path === 'am/generate' ? j : j.userData || {}
      if (a.email) await sb('/rest/v1/account_history', { method: 'POST', body: {
        user_id: u.id, email: String(a.email), order_id: a.orderId || null, plan_name: a.planName || null,
        valid_until: a.validUntil ? String(a.validUntil) : null, method: path === 'am/generate' ? 'auto' : 'manual'
      } }).catch(e => console.error(e.message))
    }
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
