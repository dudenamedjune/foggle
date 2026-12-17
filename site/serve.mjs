import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

// Serves the static marketing site in this directory (site-dark/), plus a small
// allowlist of repo docs so the footer links open as readable plain text.
const root = resolve(fileURLToPath(new URL('.', import.meta.url)))
const repoRoot = resolve(root, '..')
const port = Number(process.env.PORT ?? 5175)

const docRoutes = new Map([
  ['/README.md', resolve(repoRoot, 'README.md')],
  ['/spec/MVP.md', resolve(repoRoot, 'spec', 'MVP.md')],
  ['/docs/guide.md', resolve(repoRoot, 'docs', 'guide.md')],
])

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
}

function sendText(response, status, text) {
  response.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' })
  response.end(text)
}

/**
 * Resolves a request pathname to a file inside `root`.
 * Returns null for malformed paths, traversal attempts, missing files and
 * anything that is not a regular file inside the site directory.
 */
async function resolveFile(pathname) {
  let decoded
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    return null
  }
  if (decoded.includes('\0')) return null
  // Reject any explicit `..` segment before URL/path normalisation can hide it.
  if (decoded.split(/[\\/]/).includes('..')) return null

  const doc = docRoutes.get(decoded)
  if (doc) {
    try {
      const info = await stat(doc)
      return info.isFile() ? doc : null
    } catch {
      return null
    }
  }

  // Directory paths serve their index.html so /docs/ works.
  const relative = decoded.endsWith('/') ? `${decoded}index.html` : decoded
  const file = resolve(join(root, '.' + relative))
  if (file !== root && !file.startsWith(root + sep)) return null

  try {
    const info = await stat(file)
    if (!info.isFile()) return null
    return file
  } catch {
    return null
  }
}

const server = createServer(async (request, response) => {
  const method = request.method ?? 'GET'
  if (method !== 'GET' && method !== 'HEAD') {
    response.writeHead(405, {
      'content-type': 'text/plain; charset=utf-8',
      allow: 'GET, HEAD',
    })
    response.end('method not allowed')
    return
  }

  let pathname = '/'
  try {
    pathname = new URL(request.url ?? '/', 'http://localhost').pathname
  } catch {
    sendText(response, 400, 'bad request')
    return
  }

  const file = await resolveFile(pathname)
  if (!file) {
    sendText(response, 404, 'not found')
    return
  }

  try {
    const body = await readFile(file)
    response.writeHead(200, {
      'content-type': types[extname(file).toLowerCase()] ?? 'application/octet-stream',
      'content-length': body.byteLength,
      'cache-control': 'no-cache',
    })
    response.end(method === 'HEAD' ? undefined : body)
  } catch {
    sendText(response, 404, 'not found')
  }
})

server.listen(port, () => {
  console.log(`foggle site -> http://localhost:${port}`)
})
