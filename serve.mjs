// Minimal streaming server for the finished film (supports HTTP Range = seekable playback)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const FILE = path.join(process.cwd(), 'ameed-claymation-short-film.mp4');

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>امید — Claymation Short Film</title>
<style>
  body { margin:0; font-family: Georgia, serif; background:#14100b; color:#f2e6cd; min-height:100vh;
         display:flex; flex-direction:column; align-items:center; justify-content:center; gap:18px; padding:24px; }
  h1 { font-size: 42px; margin: 0; color:#f9ecc9; text-shadow: 0 0 26px rgba(255,205,125,.6); font-weight:normal; }
  p  { margin:0; opacity:.75; letter-spacing:.5px; }
  video { width:min(92vw, 1100px); border-radius:12px; box-shadow:0 18px 60px rgba(0,0,0,.65); background:#000; }
  .btn { display:inline-block; margin-top:6px; padding:12px 26px; border-radius:999px; text-decoration:none;
         background:linear-gradient(135deg,#e8b04f,#c98a2e); color:#241505; font-weight:bold; letter-spacing:.5px; }
  .hint { font-size:13px; opacity:.55; }
</style>
</head>
<body>
  <h1>امید</h1>
  <p>15-second claymation stop-motion short film &middot; 1920&times;1080</p>
  <video controls playsinline preload="auto" autoplay muted>
    <source src="/video.mp4" type="video/mp4">
  </video>
  <a class="btn" href="/download" download="ameed-claymation-short-film.mp4">⬇ Download the MP4 (8 MB)</a>
  <div class="hint">If playback starts muted, use the speaker icon in the player to unmute.</div>
  <div class="hint">Button not working? Browse to <b>/download</b> on this same address — your browser's save dialog will pop up.</div>
</body>
</html>`;

http
  .createServer((req, res) => {
    const url = (req.url || '/').split('?')[0];
    if (url === '/' || url === '/index.html') {
      res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'});
      res.end(PAGE);
      return;
    }
    if (url === '/download') {
      const size = fs.statSync(FILE).size;
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': size,
        'Content-Disposition': 'attachment; filename="ameed-claymation-short-film.mp4"',
        'Accept-Ranges': 'bytes',
      });
      fs.createReadStream(FILE).pipe(res);
      return;
    }
    if (url === '/video.mp4' || url === '/ameed-claymation-short-film.mp4') {
      const size = fs.statSync(FILE).size;
      const range = req.headers.range;
      if (range) {
        const m = /bytes=(\d*)-(\d*)/.exec(range);
        let start = m && m[1] ? parseInt(m[1], 10) : 0;
        let end = m && m[2] ? parseInt(m[2], 10) : size - 1;
        if (start >= size) {
          res.writeHead(416, {'Content-Range': `bytes */${size}`});
          res.end();
          return;
        }
        end = Math.min(end, size - 1);
        res.writeHead(206, {
          'Content-Type': 'video/mp4',
          'Content-Length': end - start + 1,
          'Content-Range': `bytes ${start}-${end}/${size}`,
          'Accept-Ranges': 'bytes',
        });
        fs.createReadStream(FILE, {start, end}).pipe(res);
      } else {
        res.writeHead(200, {
          'Content-Type': 'video/mp4',
          'Content-Length': size,
          'Accept-Ranges': 'bytes',
        });
        fs.createReadStream(FILE).pipe(res);
      }
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  })
  .listen(8090, '0.0.0.0', () => {
    console.log('Video page ready at http://0.0.0.0:8090');
  });
