// Roda o app neste computador, com a tradução: node servidor-local.mjs
// Depois abra http://localhost:8888. A chave é lida do arquivo .env.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import traduzir from './netlify/functions/traduzir.mjs';

const pasta = new URL('./', import.meta.url);
const env = fileURLToPath(new URL('.env', pasta));
if (existsSync(env)) process.loadEnvFile(env);
const PORTA = Number(process.env.PORT) || 8888;
const TIPOS = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png' };
// Só estes arquivos são servidos: o .env nunca sai daqui.
const PUBLICOS = /^\/(index\.html|app\.js|style\.css|dados-offline\.js|(dados|conteudo)\/[\w-]+\.json|img\/[\w-]+\.png)$/;

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/api/traduzir') {
      const partes = [];
      for await (const p of req) partes.push(p);
      const corpo = req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(partes);
      const r = await traduzir(new Request(url, { method: req.method, headers: { 'content-type': 'application/json' }, body: corpo }));
      res.writeHead(r.status, Object.fromEntries(r.headers));
      return res.end(await r.text());
    }
    const caminho = url.pathname === '/' ? '/index.html' : url.pathname;
    if (!PUBLICOS.test(caminho)) { res.writeHead(404); return res.end('404'); }
    const conteudo = await readFile(new URL('.' + caminho, pasta));
    res.writeHead(200, { 'Content-Type': TIPOS[caminho.split('.').pop()] + '; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(conteudo);
  } catch (e) { console.error(e); if (!res.headersSent) res.writeHead(500); res.end(); }
}).listen(PORTA, '127.0.0.1', () => console.log('Romanik em http://localhost:' + PORTA));
