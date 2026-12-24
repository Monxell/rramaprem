const { sb, getStatus, count, currentUser, requireUser, hashPassword, verifyPassword, json } = require('../lib/core')
// kalau fungsi leaderboard belum dibuat di Supabase, kartunya disembunyikan saja
// periode mengikuti WIB: minggu mulai Senin, bulan mulai tanggal 1
const top = body => sb('/rest/v1/rpc/leaderboard', { method: 'POST', body }).catch(e => { console.error(e.message); return null })
const since = period => {
  if (period === 'all') return {}
  const now = new Date(Date.now() + 7 * 3600e3)
  const day = period === 'month' ? 1 : now.getUTCDate() - (now.getUTCDay() + 6) % 7
  return { since: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), day) - 7 * 3600e3).toISOString() }
}
const upsert = (table, body) => sb('/rest/v1/' + table, { method: 'POST', prefer: 'resolution=merge-duplicates', body })

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  try {
    // halaman status: publik, tanpa login (digabung di sini supaya jumlah fungsi Vercel tidak bertambah)
    if (req.method === 'GET' && req.query.status) {
      const [status, summary] = await Promise.all([getStatus(), sb('/rest/v1/rpc/public_status', { method: 'POST', body: {} }).catch(e => { console.error(e.message); return null })])
      return json(res, 200, { ok: true, status, summary })
    }
    // leaderboard bersifat publik, sama seperti ulasan
    if (req.method === 'GET' && ['week', 'month', 'all'].includes(req.query.board)) return json(res, 200, { ok: true, board: await top(since(req.query.board)) })
    // tamu (belum login) hanya boleh melihat data publik
    if (req.method === 'GET' && !(await currentUser(req))) {
      const safe = p => p.catch(e => { console.error(e.message); return [] })
      const [all, [price], reviews, status] = await Promise.all([
        count('/rest/v1/activations?select=id').catch(() => 0),
        safe(sb('/rest/v1/settings?key=eq.prices&select=value')),
        safe(sb('/rest/v1/reviews?select=stars,body,users(name,avatar)&order=created_at.desc&limit=10')),
        getStatus()
      ])
      return json(res, 200, { ok: true, user: null, stats: { total: 0, today: 0, all }, prices: price?.value || [], reviews, status })
    }
    const u = await requireUser(req, res)
    if (!u) return
    const me = `/rest/v1/users?id=eq.${u.id}`
    const fail = message => json(res, 400, { ok: false, message })
    // riwayat akun dan token milik sendiri (digabung di sini supaya jumlah fungsi Vercel tidak bertambah)
    if (req.method === 'GET' && req.query.history) {
      const [accounts, logs, topups] = await Promise.all([
        sb(`/rest/v1/account_history?user_id=eq.${u.id}&select=email,order_id,valid_until,method,created_at&order=id.desc&limit=100`),
        sb(`/rest/v1/token_logs?user_id=eq.${u.id}&select=delta,balance,reason,created_at&order=id.desc&limit=50`),
        sb(`/rest/v1/payments?user_id=eq.${u.id}&select=credit,total,status,expired_at,created_at&order=created_at.desc&limit=20`)
      ])
      return json(res, 200, { ok: true, accounts, logs, topups })
    }
    if (req.method === 'POST') {
      const b = req.body || {}
      if (b.action === 'profile') {
        const name = String(b.name || '').trim().slice(0, 50)
        if (name.length < 2) return fail('Nama minimal 2 huruf')
        const patch = { name }
        if (b.avatar) {
          if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b.avatar) || b.avatar.length > 60000) return fail('Foto tidak valid')
          patch.avatar = b.avatar
        }
        await sb(me, { method: 'PATCH', body: patch })
      } else if (b.action === 'password') {
        const [row] = await sb(me + '&select=password_hash')
        if (!verifyPassword(String(b.old || ''), row.password_hash)) return fail('Password lama salah')
        if (String(b.password || '').length < 6) return fail('Password baru minimal 6 karakter')
        await sb(me, { method: 'PATCH', body: { password_hash: hashPassword(String(b.password)) } })
      } else if (b.action === 'review') {
        const stars = Math.floor(Number(b.stars)), body = String(b.body || '').trim().slice(0, 200)
        if (!(stars >= 1 && stars <= 5) || !body) return fail('Pilih bintang dan tulis ulasan')
        await upsert('reviews', { user_id: u.id, stars, body })
      } else if (b.action === 'clearHistory') {
        await sb(`/rest/v1/account_history?user_id=eq.${u.id}`, { method: 'DELETE' })
      } else return fail('Aksi tidak dikenal')
      return json(res, 200, { ok: true })
    }
    const safe = p => p.catch(e => { console.error(e.message); return [] })
    // hitungan aktivasi milik akun ini saja, "hari ini" mengikuti WIB
    const day = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
    const mine = `/rest/v1/activations?user_id=eq.${u.id}&select=id`
    const num = p => count(p).catch(e => { console.error(e.message); return 0 })
    const [total, today, all, [profile], [price], reviews, status] = await Promise.all([
      num(mine),
      num(mine + '&created_at=gte.' + encodeURIComponent(day + 'T00:00:00+07:00')),
      num('/rest/v1/activations?select=id'), // gabungan semua akun
      safe(sb(me + '&select=name,avatar')),
      safe(sb('/rest/v1/settings?key=eq.prices&select=value')),
      safe(sb('/rest/v1/reviews?select=stars,body,users(name,avatar)&order=created_at.desc&limit=10')),
      getStatus()
    ])
    json(res, 200, { ok: true, user: { ...u, ...profile, stats: { total, today, all } }, prices: price?.value || [], reviews, status })
  } catch (e) { json(res, 500, { ok: false, message: e.message }) }
}
