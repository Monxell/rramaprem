// Proxy Vercel: meneruskan request ke API AM Prem dan menambahkan X-VIP-Key dari environment variable VIP_KEY.
// Pemakaian: /api/proxy?path=send-link , /api/proxy?path=verify-link , /api/proxy?path=am/generate , /api/proxy?path=stats
const UPSTREAM = 'https://am.noxxyrorr.biz.id'

export default async function handler(req, res) {
  const key = process.env.VIP_KEY
  if (!key) return res.status(500).json({ ok: false, message: 'VIP_KEY belum diisi di Vercel' })

  const path = String(req.query.path || '')
  if (!path) return res.status(400).json({ ok: false, message: 'parameter path kosong' })

  const qs = new URLSearchParams(req.query)
  qs.delete('path')
  const url = `${UPSTREAM}/api/${path}${qs.toString() ? '?' + qs.toString() : ''}`

  const headers = { 'x-vip-key': key }
  let body
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    headers['content-type'] = 'application/json'
    body = JSON.stringify(req.body ?? {})
  }

  try {
    const r = await fetch(url, { method: req.method, headers, body })
    const text = await r.text()
    res.setHeader('content-type', r.headers.get('content-type') || 'application/json')
    return res.status(r.status).send(text)
  } catch (e) {
    return res.status(502).json({ ok: false, message: 'proxy gagal ke upstream: ' + e.message })
  }
}
