const { sb, getStatus, count, currentUser, requireUser, hashPassword, verifyPassword, json } = require('../lib/core')
// kalau fungsi leaderboard belum dibuat di Supabase, kartunya disembunyikan saja
// periode mengikuti WIB: minggu mulai Senin, bulan mulai tanggal 1
const top = body => sb('/rest/v1/rpc/leaderboard', { method: 'POST', body }).catch(e => { console.error(e.message); return null })
const leaderboard = async () => {
  const now = new Date(Date.now() + 7 * 3600e3)
  const y = now.getUTCFullYear(), m = now.getUTCMonth(), d = now.getUTCDate()
  const since = (mo, day) => ({ since: new Date(Date.UTC(y, mo, day) - 7 * 3600e3).toISOString() })
  const [week, month, all] = await Promise.all([top(since(m, d - (now.getUTCDay() + 6) % 7)), top(since(m, 1)), top({})])
  return { week, month, all: all || [] }
}
const upsert = (table, body) => sb('/rest/v1/' + table, { method: 'POST', prefer: 'resolution=merge-duplicates', body })

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  try {
    // tamu (belum login) hanya boleh melihat data publik
    if (req.method === 'GET' && !(await currentUser(req))) {
      const safe = p => p.catch(e => { console.error(e.message); return [] })
      const [all, [price], reviews, status, board] = await Promise.all([
        count('/rest/v1/activations?select=id').catch(() => 0),
        safe(sb('/rest/v1/settings?key=eq.prices&select=value')),
        safe(sb('/rest/v1/reviews?select=stars,body,users(name,avatar)&order=created_at.desc&limit=10')),
        getStatus(),
        leaderboard()
      ])
      return json(res, 200, { ok: true, user: null, stats: { total: 0, today: 0, all }, prices: price?.value || [], reviews, status, board })
    }
    const u = await requireUser(req, res)
    if (!u) return
    const me = `/rest/v1/users?id=eq.${u.id}`
    const fail = message => json(res, 400, { ok: false, message })
    // riwayat akun dan token milik sendiri (digabung di sini supaya jumlah fungsi Vercel tidak bertambah)
    if (req.method === 'GET' && req.query.history) {
      const [accounts, logs] = await Promise.all([
        sb(`/rest/v1/account_history?user_id=eq.${u.id}&select=email,order_id,valid_until,method,created_at&order=id.desc&limit=100`),
        sb(`/rest/v1/token_logs?user_id=eq.${u.id}&select=delta,balance,reason,created_at&order=id.desc&limit=50`)
      ])
      return json(res, 200, { ok: true, accounts, logs })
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
    const [total, today, all, [profile], [price], reviews, status, board] = await Promise.all([
      num(mine),
      num(mine + '&created_at=gte.' + encodeURIComponent(day + 'T00:00:00+07:00')),
      num('/rest/v1/activations?select=id'), // gabungan semua akun
      safe(sb(me + '&select=name,avatar')),
      safe(sb('/rest/v1/settings?key=eq.prices&select=value')),
      safe(sb('/rest/v1/reviews?select=stars,body,users(name,avatar)&order=created_at.desc&limit=10')),
      getStatus(),
      leaderboard()
    ])
    json(res, 200, { ok: true, user: { ...u, ...profile, stats: { total, today, all } }, prices: price?.value || [], reviews, status, board })
  } catch (e) { json(res, 500, { ok: false, message: e.message }) }
}
