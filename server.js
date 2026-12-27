import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
createServer(async (req, res) => {
  const file = req.url === '/' ? 'index.html' : req.url.slice(1)
  try {
    if (!/^[\w.-]+$/.test(file)) throw Error()
    const data = await readFile('public/' + file)
    res.setHeader(
      'Content-Type',
      {
        js: 'text/javascript',
        html: 'text/html',
        css: 'text/css',
        png: 'image/png',
        webmanifest: 'application/manifest+json',
      }[file.split('.').pop()] || 'text/plain',
    )
    res.end(data)
  } catch {
    res.writeHead(404)
    res.end()
  }
}).listen(8080, '127.0.0.1', () => console.log('http://127.0.0.1:8080'))
