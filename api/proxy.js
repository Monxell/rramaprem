// Proxy Vercel: meneruskan request ke API AM Prem dan menambahkan X-VIP-Key dari environment variable VIP_KEY.
// verify-link dan am/generate hanya boleh dipanggil api/aktivasi.js, supaya token selalu dipotong.
const { requireUser, internalKey, tooMany, hit, json } = require('../lib/core')
const UPSTREAM = 'https://am.noxxyrorr.biz.id'
const PATHS = { 'send-link': 'user', 'verify-link': 'server', 'am/generate': 'server', stats: 'admin' }

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  try {
    const key = process.env.VIP_KEY
    if (!key) return json(res, 500, { ok: false, message: 'VIP_KEY belum diisi di Vercel' })

    const path = String(req.query.path || '')
    if (!Object.hasOwn(PATHS, path)) return json(res, 400, { ok: false, message: 'Aksi tidak dikenal' })
    const need = PATHS[path]
    if (req.method !== (path === 'stats' ? 'GET' : 'POST')) return json(res, 405, { ok: false, message: 'Method tidak diizinkan' })

    if (need === 'server') {
      if (!process.env.SESSION_SECRET || req.headers['x-internal'] !== internalKey()) return json(res, 403, { ok: false, message: 'Akses ditolak' })
    } else {
      const u = await requireUser(req, res)
      if (!u) return
      if (need === 'admin' && u.role !== 'admin') return json(res, 403, { ok: false, message: 'Khusus admin' })
      if (path === 'send-link' && u.role !== 'admin') {
        const k = 'link:' + u.id
        if (await tooMany(k, 5, 10)) return json(res, 429, { ok: false, message: 'Terlalu sering kirim link, coba lagi 10 menit lagi' })
        await hit(k)
      }
    }

    const qs = new URLSearchParams(req.query)
    qs.delete('path')
    const url = `${UPSTREAM}/api/${path}${qs.toString() ? '?' + qs.toString() : ''}`
    const headers = { 'x-vip-key': key }
    let body
    if (req.method !== 'GET') {
      headers['content-type'] = 'application/json'
      body = JSON.stringify(req.body ?? {})
    }

    const r = await fetch(url, { method: req.method, headers, body, signal: AbortSignal.timeout(48000) })
    const text = await r.text()
    res.setHeader('content-type', r.headers.get('content-type') || 'application/json')
    return res.status(r.status).send(text)
  } catch (e) {
    console.error(e.message)
    return json(res, 502, { ok: false, message: 'proxy gagal ke upstream' })
  }
}
