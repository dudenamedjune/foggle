import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = resolve(fileURLToPath(new URL('./dist', import.meta.url)))
const port = Number(process.env.PORT ?? 5173)
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
}

async function read(path) {
  const file = resolve(join(dist, path))
  if (file !== dist && !file.startsWith(dist + '/')) throw new Error('forbidden')
  return readFile(file)
}

createServer(async (request, response) => {
  const pathname = new URL(request.url ?? '/', 'http://localhost').pathname
  const filePath = pathname === '/' ? '/index.html' : pathname
  try {
    const body = await read(filePath)
    response.writeHead(200, {
      'content-type': types[extname(filePath)] ?? 'application/octet-stream',
    })
    response.end(body)
  } catch {
    try {
      // History API fallback: client-side routes like /home serve index.html.
      const body = await read('/index.html')
      response.writeHead(200, { 'content-type': types['.html'] })
      response.end(body)
    } catch {
      response.writeHead(404, { 'content-type': 'text/plain' })
      response.end('not found')
    }
  }
}).listen(port, () => {
  console.log(`foggle demo -> http://localhost:${port}`)
})
