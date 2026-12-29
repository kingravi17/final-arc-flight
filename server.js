import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
createServer(async (req, res) => {
  const [path] = req.url.split('?', 1)
  const file = path === '/' ? 'index.html' : path.slice(1)
  try {
    if (!/^[\w.-]+$/.test(file)) throw Error()
    const data = await readFile('public/' + file)
    res.setHeader(
      'Content-Type',
      {
        js: 'text/javascript',
        mjs: 'text/javascript',
        bin: 'application/octet-stream',
        html: 'text/html',
        css: 'text/css',
        png: 'image/png',
        jpg: 'image/jpeg',
        webp: 'image/webp',
        woff2: 'font/woff2',
        json: 'application/json',
        wav: 'audio/wav',
        mp3: 'audio/mpeg',
        mp4: 'video/mp4',
        webmanifest: 'application/manifest+json',
      }[file.split('.').pop()] || 'text/plain',
    )
    res.end(file==='index.html'?data.toString().replace('<html lang="en">','<html lang="en" data-local>'):data)
  } catch {
    res.writeHead(404)
    res.end()
  }
}).listen(8080, '127.0.0.1', () => console.log('http://127.0.0.1:8080'))
