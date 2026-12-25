const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createStore } = require('./store.cjs');
const files = {'/sync.js':'sync.js','/gentle-notification.mp3':'gentle-notification.mp3','/':'index.html','/index.html':'index.html','/app.js':'app.js','/shifts.js':'shifts.js','/attendance-rules.js':'attendance-rules.js','/company-reports.js':'company-reports.js','/excel-import.js':'excel-import.js','/sync.js':'sync.js','/style.css':'style.css','/sw.js':'sw.js','/manifest.webmanifest':'manifest.webmanifest','/icon-192.png':'icon-192.png','/icon-512.png':'icon-512.png'};
const mime = {'.mp3':'audio/mpeg','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png'};
function json(res, code, value) {
  res.writeHead(code, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(value));
}
async function main() {
  const store = await createStore();
  http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/api/workspace') {
        if (req.method === 'GET') return json(res, 200, await store.read());
        if (req.method !== 'PUT') return json(res, 405, {message:'Method not supported.'});
        let body = '';
        req.setEncoding('utf8');
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 20_000_000) return json(res, 413, {message:'Workspace too large.'});
        }
        let input;
        try { input = JSON.parse(body); } catch { return json(res, 400, {message:'Invalid workspace data.'}); }
        if (!input.data || input.data.version !== 1 || !Array.isArray(input.data.staff) || !Array.isArray(input.data.records) || !Array.isArray(input.data.locations) || !Array.isArray(input.data.audit) || !Number.isSafeInteger(input.revision)) {
          return json(res, 400, {message:'Invalid workspace data.'});
        }
        const result = await store.write(input.revision, input.data);
        if (!result) return json(res, 409, {message:'Workspace has changed.'});
        return json(res, 200, result);
      }
      const file = files[url.pathname];
      if (!file || req.method !== 'GET') { res.writeHead(404); return res.end('Not found'); }
      const content = await fs.readFile(path.join(__dirname, file));
      res.writeHead(200, {'Content-Type':mime[path.extname(file)] || 'application/octet-stream'});
      res.end(content);
    } catch {
      if (!res.headersSent) json(res, 500, {message:'Could not complete the request.'});
      else res.end();
    }
  }).listen(Number(process.env.PORT || 3000), process.env.HOST || (process.env.RENDER ? '0.0.0.0' : '127.0.0.1'), () => {
    console.log('Workday evaluation server is listening.');
  });
}
main().catch(() => { console.error('Could not open the workspace database.'); process.exitCode = 1; });

