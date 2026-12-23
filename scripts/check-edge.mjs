import { execFileSync } from 'node:child_process'
import { setTimeout as wait } from 'node:timers/promises'

const image = process.argv[2]
if (!image) {
  console.error('usage: node scripts/check-edge.mjs <image of the client>')
  process.exit(2)
}

const ORGANIZATION = `
require('node:http').createServer((request, response) => {
  const gym = request.url.split('/')[4]
  const answer = (status, type, body) => response.writeHead(status, { 'Content-Type': type }).end(body)
  if (!request.url.endsWith('/page/head')) return answer(200, 'text/plain', 'ready')
  if (gym === 'fuerza') return answer(200, 'text/html', '<title>Fuerza &amp; Gym</title><meta name="robots" content="index"><meta property="og:title" content="Fuerza &amp; Gym">')
  if (gym === 'lenta') return setTimeout(() => answer(200, 'text/html', '<title>Tarde</title>'), 4000)
  return answer(gym === 'caida' ? 502 : 404, 'application/problem+json', '{"title":"SECRET BODY"}')
}).listen(8081)
`

const run = `virtue-edge-${process.pid}`
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const failures = []
const check = (what, held) => {
  console.log(`check-edge: ${held ? 'ok  ' : 'FAIL'} ${what}`)
  if (!held) failures.push(what)
}

try {
  docker('network', 'create', run)
  docker('run', '-d', '--rm', '--name', `${run}-organization`, '--network', run, '--network-alias', 'organization-service', 'node:24-alpine', 'node', '-e', ORGANIZATION)
  docker('run', '-d', '--rm', '--name', `${run}-client`, '--network', run, '-p', '127.0.0.1::8080', image)
  const origin = `http://${docker('port', `${run}-client`, '8080').split('\n')[0]}`
  const get = async (path) => {
    const started = Date.now()
    const response = await fetch(origin + path)
    return { status: response.status, body: await response.text(), ms: Date.now() - started }
  }
  for (let tries = 0; tries < 50; tries++) {
    if ((await get('/gimnasio/fuerza').catch(() => ({ body: '' }))).body.includes('Fuerza')) break
    await wait(200)
  }

  const isStub = ({ status, body }) => status === 200 && body.split('<title>').length === 2 && body.includes('<title>Virtue</title>') && body.includes('noindex') && !body.includes('SECRET') && !body.includes('<!--#')

  const shown = await get('/gimnasio/fuerza?plan=1')
  check('a shown gym has its own tags and only those', shown.status === 200 && shown.body.includes('<title>Fuerza &amp; Gym</title>') && !shown.body.includes('noindex') && !shown.body.includes('<title>Virtue'))
  check('the page keeps its script', shown.body.includes('type="module"'))
  check('a page that is off leaves the stub', isStub(await get('/gimnasio/apagada')))
  check('a service that fails leaves the stub', isStub(await get('/gimnasio/caida')))
  const slow = await get('/gimnasio/lenta')
  check('a slow service leaves the stub in under two seconds', isStub(slow) && slow.ms < 2000)
  const form = await get('/gimnasio/fuerza/registro')
  check('the form is served and not listed', form.status === 200 && form.body.includes('noindex') && !form.body.includes('Fuerza'))
  for (const path of ['/_head/fuerza', '/_head/apagada']) check(`${path} gives nothing outside`, !/Fuerza|SECRET/.test((await get(path)).body))
  check('a public route of a service still answers', (await get('/organization/public/v1/gyms/fuerza/other')).body === 'ready')
  check('the client answers its own addresses', (await get('/g/fuerza/confirm-registration?c=SECRETLINK')).status === 200)

  docker('stop', '-t', '0', `${run}-organization`)
  check('without the service at all, the stub', isStub(await get('/gimnasio/fuerza')))

  const log = execFileSync('docker', ['logs', `${run}-client`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  check('the access log names the address', log.includes('/g/fuerza/confirm-registration'))
  check('the access log carries no query', !/c=|plan=|SECRETLINK/.test(log))
} finally {
  for (const args of [['rm', '-f', `${run}-client`], ['rm', '-f', `${run}-organization`], ['network', 'rm', run]]) {
    try {
      docker(...args)
    } catch {
      continue
    }
  }
}

if (failures.length > 0) process.exit(1)
