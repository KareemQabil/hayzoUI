// A static file server for built output: node serve.mjs <folder> <port>. Unknown paths get index.html, as on a host
// configured for a single-page app.
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'

const [folder, port] = process.argv.slice(2)
const root = path.resolve(folder)
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2' }

if (!existsSync(path.join(root, 'index.html'))) {
  console.error(`nothing to serve: ${root}/index.html does not exist. Build it first.`)
  process.exit(1)
}
createServer((request, response) => {
  const wanted = path.join(root, path.normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname)))
  const file = wanted.startsWith(root) && existsSync(wanted) && statSync(wanted).isFile() ? wanted : path.join(root, 'index.html')
  response.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' })
  createReadStream(file).pipe(response)
}).listen(Number(port), '127.0.0.1')
