const crypto = require('crypto')

const SB_URL = process.env.SUPABASE_URL
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const SECRET = process.env.SESSION_SECRET
const COOKIE = 'rr_session'
const WEEK = 7 * 24 * 3600

async function sb(path, { method = 'GET', body, prefer } = {}) {
  const headers = { apikey: SB_KEY, 'Content-Type': 'application/json' }
  // kunci lama (JWT) butuh Authorization, kunci baru sb_secret_ cukup apikey
  if (String(SB_KEY).startsWith('eyJ')) headers.Authorization = 'Bearer ' + SB_KEY
  if (prefer) headers.Prefer = prefer
  const r = await fetch(SB_URL + path, { method, headers, body: body ? JSON.stringify(body) : undefined })
  const text = await r.text()
  let data = null
  try { data = text ? JSON.parse(text) : null } catch {}
  if (!r.ok) throw new Error((data && (data.message || data.hint)) || 'Supabase error ' + r.status)
  return data
}

// jumlah baris tanpa mengambil datanya (tidak kena batas 1000 baris)
async function count(path) {
  const headers = { apikey: SB_KEY, Prefer: 'count=exact' }
  if (String(SB_KEY).startsWith('eyJ')) headers.Authorization = 'Bearer ' + SB_KEY
  const r = await fetch(SB_URL + path, { method: 'HEAD', headers })
  if (!r.ok) throw new Error('Supabase error ' + r.status)
  return Number((r.headers.get('content-range') || '').split('/')[1]) || 0
}

// catat perubahan token; gagal mencatat tidak boleh menggagalkan aksinya
const logToken = (uid, delta, balance, reason) =>
  sb('/rest/v1/token_logs', { method: 'POST', body: { user_id: uid, delta, balance, reason } }).catch(e => console.error(e.message))

// catat tindakan admin; gagal mencatat tidak boleh menggagalkan aksinya
const logAdmin = (adminId, action) =>
  sb('/rest/v1/admin_logs', { method: 'POST', body: { admin_id: adminId, action } }).catch(e => console.error(e.message))

// status layanan; kalau gagal dibaca dianggap normal
const getStatus = () => sb('/rest/v1/settings?key=eq.status&select=value')
  .then(r => r[0]?.value || { down: false }).catch(e => { console.error(e.message); return { down: false } })

function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex')
  return salt + ':' + crypto.scryptSync(pw, salt, 64).toString('hex')
}

function verifyPassword(pw, stored) {
  const [salt, hash] = String(stored).split(':')
  if (!salt || !hash) return false
  const test = crypto.scryptSync(pw, salt, 64)
  const real = Buffer.from(hash, 'hex')
  return real.length === test.length && crypto.timingSafeEqual(real, test)
}

function sign(payload) {
  if (!SECRET) throw new Error('SESSION_SECRET belum diisi')
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const sig = crypto.createHmac('sha256', SECRET).update(data).digest('base64url')
  return data + '.' + sig
}

function unsign(token) {
  if (!SECRET || !token || !token.includes('.')) return null
  const [data, sig] = token.split('.')
  const expect = crypto.createHmac('sha256', SECRET).update(data).digest('base64url')
  if (sig.length !== expect.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return null
  const p = JSON.parse(Buffer.from(data, 'base64url').toString())
  return p.exp < Date.now() ? null : p
}

function readCookie(req, name) {
  const found = (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith(name + '='))
  return found ? decodeURIComponent(found.slice(name.length + 1)) : null
}

function setSession(res, uid) {
  const token = sign({ uid, exp: Date.now() + WEEK * 1000 })
  res.setHeader('Set-Cookie', `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${WEEK}`)
}

function clearSession(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`)
}

async function currentUser(req) {
  const s = unsign(readCookie(req, COOKIE))
  if (!s) return null
  const rows = await sb(`/rest/v1/users?id=eq.${s.uid}&select=id,email,role,tokens,banned`)
  return (rows && rows[0]) || null
}

// pembatas percobaan; kalau tabel rate_hits belum dibuat, tidak membatasi
const ip = req => String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim()
const tooMany = (key, max, minutes) => count(`/rest/v1/rate_hits?key=eq.${encodeURIComponent(key)}&created_at=gte.${new Date(Date.now() - minutes * 60000).toISOString()}&select=key`)
  .then(n => n >= max).catch(e => { console.error(e.message); return false })
const hit = key => sb('/rest/v1/rate_hits', { method: 'POST', body: { key } }).catch(e => console.error(e.message))

// kunci khusus panggilan antar fungsi server, tidak pernah dikirim ke browser
const internalKey = () => crypto.createHmac('sha256', String(SECRET)).update('internal-proxy').digest('hex')

function json(res, status, body) { res.status(status).json(body) }

async function requireUser(req, res) {
  const u = await currentUser(req)
  if (!u) { json(res, 401, { ok: false, message: 'Belum login' }); return null }
  if (u.banned) { json(res, 403, { ok: false, message: 'Akun kamu dibanned. Hubungi admin via WA 087797745709.' }); return null }
  return u
}

async function requireAdmin(req, res) {
  const u = await requireUser(req, res)
  if (!u) return null
  if (u.role !== 'admin') { json(res, 403, { ok: false, message: 'Khusus admin' }); return null }
  return u
}

module.exports = { internalKey, ip, tooMany, hit, getStatus, logToken, logAdmin, sb, count, hashPassword, verifyPassword, setSession, clearSession, currentUser, requireUser, requireAdmin, json }
