// node scripts/benchmark.mjs
// RSS includes the in-memory SQLite copy, JS allocations made when loading it,
// HTTP and IPC buffers, and cached gzip. It is not production memory usage.
// The HTTP client runs separately. Latency ends at the last compressed byte,
// excluding browser decompression, parsing, rendering, TLS and LAN traffic.
import { fork } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import http from 'node:http'
import { setTimeout as wait } from 'node:timers/promises'
import { DatabaseSync } from 'node:sqlite'
import { application } from '../server/app.mjs'

const scope = 'tysiac-tronow'
const statePath = '/api/state?scope=' + scope
const round = value => Number(value.toFixed(3))
const mib = bytes => round(bytes / 1048576)
const rss = () => mib(process.memoryUsage.rss())

function copyCampaign(db) {
  const source = new DatabaseSync(new URL('../data/kroniki.sqlite', import.meta.url), { readOnly: true })
  try {
    source.exec('BEGIN')
    const campaign = source.prepare('SELECT id, title FROM campaigns WHERE id=?').get(scope)
    if (!campaign) throw Error('Brak zaimportowanej kampanii.')
    db.prepare('INSERT INTO campaigns(id, title) VALUES(?, ?)').run(scope, campaign.title)
    const columns = 'scope, id, contents, rev, deleted, updated'
    const rows = source.prepare(`SELECT ${columns} FROM entries WHERE scope IN ('world', ?)`)
    const insert = db.prepare(`INSERT INTO entries(${columns}) VALUES(?,?,?,?,?,?)`)
    let count = 0
    for (const row of rows.iterate(scope)) {
      insert.run(row.scope, row.id, row.contents, row.rev, row.deleted, row.updated)
      count++
    }
    return count
  } finally {
    source.close()
  }
}

async function client({ port, key }) {
  const agent = new http.Agent({ keepAlive: true, maxSockets: 1 })
  let cookie
  async function request(path, body) {
    const headers = { 'x-benchmark': key, 'accept-encoding': 'gzip' }
    if (cookie) headers.cookie = cookie
    if (body) Object.assign(headers, { 'content-type': 'application/json', 'x-kroniki': '1' })
    const start = performance.now()
    const req = http.request({ host: '127.0.0.1', port, path, agent, headers, method: body ? 'POST' : 'GET' })
    req.setTimeout(30000, () => req.destroy(Error('Upłynął czas oczekiwania.')))
    req.end(body)
    const [res] = await once(req, 'response')
    let bytes = 0
    for await (const chunk of res) bytes += chunk.length
    const ms = round(performance.now() - start)
    if (res.statusCode !== 200 || !bytes) throw Error('HTTP ' + res.statusCode)
    if (path === statePath && res.headers['content-encoding'] !== 'gzip') throw Error('Brak gzip.')
    if (body) cookie = res.headers['set-cookie'][0].split(';')[0]
    return { ms, bytes }
  }
  try {
    await request('/api/setup', JSON.stringify({ login: 'Benchmark', password: randomUUID() }))
    const first = await request(statePath)
    const second = await request(statePath)
    if (first.bytes !== second.bytes) throw Error('Różne rozmiary odpowiedzi.')
    const polls = []
    for (let i = 0; i < 30; i++) polls.push((await request('/api/version')).ms)
    polls.sort((a, b) => a - b)
    return {
      gzipBytes: first.bytes, firstStateMs: first.ms, secondStateMs: second.ms,
      versionPolls: polls.length, versionMedianMs: round((polls[14] + polls[15]) / 2), versionP95Ms: polls[28]
    }
  } finally {
    agent.destroy()
  }
}

async function benchmark() {
  const db = new DatabaseSync(':memory:')
  const key = randomUUID()
  const handle = application(db, '.tmp')
  const stats = { rssBeforeCopyMiB: rss() }
  // Keep the synthetic owner setup and private campaign inaccessible to other local clients.
  const server = http.createServer((req, res) => {
    if (req.headers['x-benchmark'] !== key) return res.writeHead(403).end()
    if (req.url === '/api/setup') res.once('finish', () => { stats.rssAfterSetupMiB = rss() })
    if (req.url === statePath) res.once('finish', () => { stats.rssAfterFirstStateMiB ??= rss() })
    return handle(req, res)
  })
  try {
    stats.copiedRows = copyCampaign(db)
    stats.sqliteMiB = mib(db.prepare('PRAGMA page_count').get().page_count * db.prepare('PRAGMA page_size').get().page_size)
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    stats.rssStartupMiB = rss()
    const child = fork(import.meta.filename, ['--client'])
    let results
    child.once('message', data => { results = data })
    child.send({ port: server.address().port, key })
    const [code] = await once(child, 'exit')
    if (code !== 0 || !results) throw Error('Pomiar klienta nie powiódł się.')
    await wait(1000)
    const start = performance.now()
    const cpu = process.cpuUsage()
    await wait(5000)
    const { user, system } = process.cpuUsage(cpu)
    const elapsed = performance.now() - start
    console.log(JSON.stringify({
      ...stats, ...results, rssIdleMiB: rss(), idleMs: round(elapsed),
      idleCpuMs: round((user + system) / 1000), idleCpuOneCorePercent: round((user + system) / (10 * elapsed))
    }, null, 2))
  } finally {
    server.close()
    db.close()
  }
}

if (process.argv[2] === '--client' && process.send) {
  const [config] = await once(process, 'message')
  process.send(await client(config))
} else {
  await benchmark()
}
