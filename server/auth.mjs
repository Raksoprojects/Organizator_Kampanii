import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'

const sessionLifetime = 7 * 24 * 60 * 60 * 1000
const derive = (password, salt) => scryptSync(password, salt, 32, {
  N: 65536, r: 8, p: 2, maxmem: 96 * 1024 * 1024
})
const digest = token => createHash('sha256').update(token).digest('hex')
const validToken = token => typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token)
const handle = name => name.normalize('NFKC').trim().toLowerCase()

function fail(status, message) {
  throw Object.assign(new Error(message), { status })
}

function newPassword(password) {
  if (typeof password !== 'string' || password.trim().length < 10 || password.length > 256) {
    fail(400, 'Hasło musi mieć od 10 do 256 znaków.')
  }
  const salt = randomBytes(16)
  return [salt, derive(password, salt)]
}

function unsafeFragment() {
  fail(400, 'Wybierz sam jawny tekst. Usuń sekrety, materiał dla MG, metadane, osadzenia i kod.')
}

// Snapshots are plain text. Reject markup whose visible boundary is ambiguous.
export function plainFragment(text) {
  if (typeof text !== 'string' || text.length > 100_000) {
    fail(400, 'Fragment może mieć maksymalnie 100 000 znaków.')
  }
  const source = text.trim().replace(/\r\n?/g, '\n')
  if (/\[!\s*(?:sekret|tajne|ukryte|secret|spoiler|gm|mg|dm|private)|\bdla\s+(?:MG|mistrza gry)\b|\btylko\s+MG\b/iu.test(source)
      || /%%|<!--|-->|!\[|`|~~~|<\/?[a-z!]|\u0000|(?:obsidian|file):\/\/|[\p{L}\d_]::/iu.test(source)
      || /^[ \t]*(?:>[ \t]*)*(?:---[ \t]*$|\[!|\[[^\]\n]+\]:|(?:typ|aliases|kanon|zrodlo|tags|ujawniony|rel_\w+)[ \t]*:)/im.test(source)) {
    unsafeFragment()
  }
  const result = source
    .replace(/\[\[([^\[\]\n]+)\]\]/g, (_, target) => {
      const [path, label, ...extra] = target.replaceAll('\\|', '|').split('|')
      if (extra.length) unsafeFragment()
      if (label !== undefined) return label.trim()
      const [name, anchor] = path.split('#')
      return name.split(/[\\/]/).at(-1).replace(/\.md$/i, '').trim() || anchor?.trim() || ''
    })
    .replace(/\[([^\[\]\n]*)\]\([^()\n]*\)/g, '$1')
    .replace(/^[ \t]{0,3}(?:#{1,6}|>)[ \t]+/gm, '')
    .replace(/[ \t]+\^[\w-]+[ \t]*$/gm, '')
    .replaceAll('**', '')
    .trim()
  if (/\[\[|\]\]|\]\s*[\[(]|\[!|<\/?[a-z!]/i.test(result)) unsafeFragment()
  return result
}

export function createAuth(db) {
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS auth_users (
      id TEXT PRIMARY KEY, login TEXT NOT NULL, handle TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL CHECK (role IN ('gm', 'player')),
      salt BLOB NOT NULL, password_hash BLOB NOT NULL
    ) STRICT;
    CREATE UNIQUE INDEX IF NOT EXISTS auth_single_owner ON auth_users(role) WHERE role = 'gm';
    CREATE TABLE IF NOT EXISTS auth_sessions (
      digest TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
      expires INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS auth_shares (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, created TEXT NOT NULL,
      playerId TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
      campaignId TEXT NOT NULL, entryId TEXT NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS auth_recipient ON auth_shares(playerId, created DESC);
  `)

  function atomic(fn) {
    db.exec('SAVEPOINT auth_change')
    try {
      const result = fn()
      db.exec('RELEASE auth_change')
      return result
    } catch (error) {
      db.exec('ROLLBACK TO auth_change; RELEASE auth_change')
      throw error
    }
  }

  const roleOf = id => typeof id === 'string' && db.prepare('SELECT role FROM auth_users WHERE id = ?').get(id)?.role
  const hasOwner = () => !!db.prepare("SELECT 1 FROM auth_users WHERE role = 'gm'").get()

  function requireGM(gm) {
    if (gm?.role !== 'gm' || roleOf(gm.id) !== 'gm') fail(403, 'Ta czynność jest dostępna tylko dla MG.')
  }

  function requirePlayer(id) {
    if (roleOf(id) !== 'player') fail(404, 'Nie znaleziono konta gracza.')
  }

  function createUser(login, password, role) {
    const name = typeof login === 'string' ? login.normalize('NFKC').trim() : ''
    if (!/^[\p{L}\p{M}\p{N} ._@-]{2,48}$/u.test(name)) {
      fail(400, 'Użyj od 2 do 48 znaków w loginie. Dozwolone są litery, cyfry, spacje i znaki . _ @ -')
    }
    if (db.prepare('SELECT 1 FROM auth_users WHERE handle = ?').get(handle(name))) {
      fail(409, 'Ten login jest już zajęty.')
    }
    const id = randomUUID()
    db.prepare('INSERT INTO auth_users(id, login, handle, role, salt, password_hash) VALUES(?, ?, ?, ?, ?, ?)')
      .run(id, name, handle(name), role, ...newPassword(password))
    return { id, login: name, role }
  }

  return {
    hasOwner,
    setup(login, password) {
      if (hasOwner()) fail(409, 'Konto MG już istnieje.')
      return createUser(login, password, 'gm')
    },
    login(login, password) {
      const invalid = () => fail(401, 'Nieprawidłowy login lub hasło.')
      if (typeof login !== 'string' || login.length > 256 || typeof password !== 'string' || password.length > 256) invalid()
      const found = db.prepare('SELECT * FROM auth_users WHERE handle = ?').get(handle(login))
      const candidate = derive(password, found?.salt ?? randomBytes(16))
      if (!found || !timingSafeEqual(found.password_hash, candidate)) invalid()
      const { id, login: name, role } = found
      const token = randomBytes(32).toString('base64url')
      const now = Date.now()
      db.prepare('DELETE FROM auth_sessions WHERE expires <= ?').run(now)
      db.prepare('INSERT INTO auth_sessions(digest, user_id, expires) VALUES(?, ?, ?)').run(digest(token), id, now + sessionLifetime)
      return { user: { id, login: name, role }, token }
    },
    user(token) {
      if (!validToken(token)) return null
      const row = db.prepare(`SELECT id, login, role FROM auth_users
        JOIN auth_sessions ON id = user_id WHERE digest = ? AND expires > ?`).get(digest(token), Date.now())
      return row ? { ...row } : null
    },
    logout(token) {
      if (validToken(token)) db.prepare('DELETE FROM auth_sessions WHERE digest = ?').run(digest(token))
    },
    players(gm) {
      requireGM(gm)
      return db.prepare("SELECT id, login, role FROM auth_users WHERE role = 'player' ORDER BY handle").all().map(row => ({ ...row }))
    },
    addPlayer(gm, login, password) {
      requireGM(gm)
      return createUser(login, password, 'player')
    },
    removePlayer(gm, playerId) {
      requireGM(gm)
      requirePlayer(playerId)
      db.prepare("DELETE FROM auth_users WHERE id = ? AND role = 'player'").run(playerId)
    },
    resetPassword(gm, playerId, password) {
      requireGM(gm)
      requirePlayer(playerId)
      const credentials = newPassword(password)
      atomic(() => {
        db.prepare('UPDATE auth_users SET salt = ?, password_hash = ? WHERE id = ?').run(...credentials, playerId)
        db.prepare('DELETE FROM auth_sessions WHERE user_id = ?').run(playerId)
      })
    },
    publish(gm, data) {
      requireGM(gm)
      const { playerIds, campaignId, entryId } = data ?? {}
      if (!Array.isArray(playerIds) || !playerIds.length) fail(400, 'Wybierz przynajmniej jednego gracza.')
      if (![campaignId, entryId].every(id => typeof id === 'string' && id.trim())) fail(400, 'Wybierz kampanię i wpis.')
      const title = plainFragment(data.title)
      const body = plainFragment(data.body)
      if (!title || title.length > 200 || title.includes('\n')) fail(400, 'Podaj tytuł w jednej linii, do 200 znaków.')
      if (!body) fail(400, 'Wybierz fragment do udostępnienia.')
      const ids = [...new Set(playerIds)]
      const created = new Date().toISOString()
      const insert = db.prepare('INSERT INTO auth_shares(id, title, body, created, playerId, campaignId, entryId) VALUES(?,?,?,?,?,?,?)')
      return atomic(() => ids.map(playerId => {
        requirePlayer(playerId)
        const id = randomUUID()
        insert.run(id, title, body, created, playerId, campaignId, entryId)
        return { id, title, body, created, playerId, campaignId, entryId }
      }))
    },
    shares(user) {
      if (user?.role === 'gm') {
        requireGM(user)
        return db.prepare('SELECT id, title, body, created, playerId, campaignId, entryId FROM auth_shares ORDER BY created DESC, rowid DESC')
          .all().map(row => ({ ...row }))
      }
      if (user?.role !== 'player' || roleOf(user.id) !== 'player') fail(403, 'Brak dostępu do materiałów.')
      return db.prepare('SELECT id, title, body, created FROM auth_shares WHERE playerId = ? ORDER BY created DESC, rowid DESC')
        .all(user.id).map(row => ({ ...row }))
    },
    revoke(gm, shareId) {
      requireGM(gm)
      if (typeof shareId !== 'string' || !db.prepare('DELETE FROM auth_shares WHERE id = ?').run(shareId).changes) {
        fail(404, 'Nie znaleziono udostępnionego materiału.')
      }
    }
  }
}
