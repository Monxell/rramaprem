const { sb, getStatus, logAdmin, requireAdmin, json } = require('../../lib/core')

module.exports = async (req, res) => {
  try {
    const admin = await requireAdmin(req, res)
    if (!admin) return
    const b = req.body || {}
    if (req.method === 'GET') {
      const [items, price, reviews, status] = await Promise.all([
        sb('/rest/v1/broadcasts?select=id,message,created_at&order=created_at.desc&limit=20'),
        sb('/rest/v1/settings?key=eq.prices&select=value'),
        sb('/rest/v1/reviews?select=user_id,stars,body,users(name)&order=created_at.desc&limit=50'),
        getStatus()
      ])
      return json(res, 200, { ok: true, items, prices: price[0]?.value || [], reviews, status })
    }
    if (req.method === 'DELETE') {
      const id = String(b.id || b.review || '')
      if (!/^[0-9a-f-]{36}$/i.test(id)) return json(res, 400, { ok: false, message: 'ID tidak valid' })
      await sb(b.review ? `/rest/v1/reviews?user_id=eq.${id}` : `/rest/v1/broadcasts?id=eq.${id}`, { method: 'DELETE' })
      await logAdmin(admin.id, b.review ? 'Hapus ulasan' : 'Hapus broadcast')
    } else if (typeof b.down === 'boolean') {
      const message = String(b.message || '').trim().slice(0, 200) || 'Aktivasi sedang gangguan. Coba lagi nanti, token kamu aman.'
      await sb('/rest/v1/settings', { method: 'POST', prefer: 'resolution=merge-duplicates', body: { key: 'status', value: { down: b.down, message } } })
      await logAdmin(admin.id, b.down ? `Tandai gangguan: ${message}` : 'Layanan diaktifkan kembali')
      // riwayat untuk halaman status
      await (b.down
        ? sb('/rest/v1/outages', { method: 'POST', body: { message } })
        : sb('/rest/v1/outages?ended_at=is.null', { method: 'PATCH', body: { ended_at: new Date().toISOString() } })
      ).catch(e => console.error(e.message))
    } else if (Array.isArray(b.prices)) {
      const value = b.prices.slice(0, 8).map(p => ({ credit: Math.floor(Number(p.credit)), price: String(p.price || '').trim().slice(0, 30) }))
      if (value.some(p => !(p.credit > 0) || !p.price)) return json(res, 400, { ok: false, message: 'Isi jumlah kredit dan harga di setiap paket' })
      await sb('/rest/v1/settings', { method: 'POST', prefer: 'resolution=merge-duplicates', body: { key: 'prices', value } })
      await logAdmin(admin.id, 'Ubah harga: ' + value.map(p => `${p.credit} kredit ${p.price}`).join(', '))
    } else {
      const message = String(b.message || '').trim()
      if (!message || message.length > 500) return json(res, 400, { ok: false, message: 'Pesan 1-500 karakter' })
      await sb('/rest/v1/broadcasts', { method: 'POST', body: { message, created_by: admin.id } })
      await logAdmin(admin.id, `Kirim broadcast: ${message.slice(0, 80)}`)
    }
    json(res, 200, { ok: true })
  } catch (e) { json(res, 500, { ok: false, message: e.message }) }
}
