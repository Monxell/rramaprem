const { sb, requireUser, json } = require('../lib/core')

async function forcepay(action, body) {
  const { FORCEPAY_BASE, FORCEPAY_API_KEY, WEBSITE_URL } = process.env
  if (!FORCEPAY_BASE || !FORCEPAY_API_KEY) throw new Error('Pembayaran otomatis belum disetel')
  const headers = { 'x-api-key': FORCEPAY_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' }
  if (WEBSITE_URL) headers.Origin = WEBSITE_URL
  const r = await fetch(`${FORCEPAY_BASE.replace(/\/+$/, '')}/api/tools/${action}`, {
    method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(8000)
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || !j.success) throw new Error(j.message || 'ForcePay error ' + r.status)
  return j
}

// harga diambil dari pengaturan admin di server, bukan dari browser
const rupiah = s => Number(String(s).replace(/\D/g, '')) * (/\d\s*(rb|ribu|k)\b/i.test(s) ? 1000 : 1)
const setStatus = (inv, status) => sb(`/rest/v1/payments?invoice_id=eq.${encodeURIComponent(inv)}&status=eq.pending`, { method: 'PATCH', body: { status } })
const pendingOf = uid => sb(`/rest/v1/payments?user_id=eq.${uid}&status=eq.pending&select=invoice_id,credit,amount,total,qris_image,expired_at`).then(r => r[0])
const view = p => ({ invoice: p.invoice_id, credit: p.credit, amount: p.amount, total: p.total, qris: p.qris_image, expired: p.expired_at })

// tanya status resmi ke ForcePay; token hanya ditambah kalau benar-benar lunas
async function sync(p) {
  const s = await forcepay('check', { invoice: p.invoice_id })
  if (s.sandbox || s.simulated || s.status === 'SIMULATED_PAID') return { state: 'sandbox' }
  if (s.status === 'OK' && s.paid === true && Number(s.total_amount) === p.total) {
    const tokens = await sb('/rest/v1/rpc/settle_payment', { method: 'POST', body: { inv: p.invoice_id } })
    return { state: 'paid', credit: p.credit, tokens }
  }
  if (s.status === 'CANCELLED' || s.status === 'EXP') {
    await setStatus(p.invoice_id, s.status === 'EXP' ? 'expired' : 'cancelled')
    return { state: s.status === 'EXP' ? 'expired' : 'cancelled' }
  }
  return { state: 'pending', pay: view(p) }
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return json(res, 405, { ok: false, message: 'Method tidak diizinkan' })
  try {
    const u = await requireUser(req, res)
    if (!u) return
    const { action, credit } = req.body || {}
    const p = await pendingOf(u.id)

    if (action === 'check') return json(res, 200, { ok: true, ...(p ? await sync(p) : { state: 'none' }) })

    if (action === 'cancel') {
      if (!p) return json(res, 200, { ok: true, state: 'none' })
      try { await forcepay('cancel', { invoice: p.invoice_id }) }
      catch (e) { return json(res, 200, { ok: true, ...await sync(p) }) } // mungkin sudah dibayar
      await setStatus(p.invoice_id, 'cancelled')
      return json(res, 200, { ok: true, state: 'cancelled' })
    }

    if (action !== 'create') return json(res, 400, { ok: false, message: 'Aksi tidak dikenal' })
    const [row] = await sb('/rest/v1/settings?key=eq.prices&select=value')
    const pack = (row?.value || []).find(x => Number(x.credit) === Number(credit))
    const amount = pack ? rupiah(pack.price) : 0
    if (!(amount > 0 && amount <= 10000000)) return json(res, 400, { ok: false, message: 'Paket tidak tersedia' })

    if (p) {
      const s = await sync(p)
      if (s.state === 'paid') return json(res, 200, { ok: true, ...s })
      // tagihan yang masih menunggu harus diselesaikan dulu, paket lain tidak membuat tagihan baru
      if (s.state === 'pending') return json(res, 200, { ok: true, ...s })
      if (s.state === 'sandbox') {
        await forcepay('cancel', { invoice: p.invoice_id }).catch(() => {})
        await setStatus(p.invoice_id, 'cancelled')
      }
    }

    const inv = await forcepay('send', { amount })
    const made = {
      invoice_id: String(inv.invoice_id), user_id: u.id, credit: Number(credit), amount, total: Number(inv.total_amount),
      qris_image: String(inv.qris_image), expired_at: inv.expired_time
    }
    try { await sb('/rest/v1/payments', { method: 'POST', body: made }) }
    catch (e) { await forcepay('cancel', { invoice: made.invoice_id }).catch(() => {}); throw e }
    json(res, 200, { ok: true, state: 'pending', pay: view(made), sandbox: !!inv.sandbox })
  } catch (e) { console.error(e.message); json(res, 500, { ok: false, message: e.message }) }
}
