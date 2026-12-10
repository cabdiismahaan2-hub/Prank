const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const BOT_TOKEN = process.env['Telefram.token'] || process.env.TELEGRAM_BOT_TOKEN;
const CHAT_ID = process.env['Telegram.id'] || process.env.TELEGRAM_CHAT_ID;
const MAX_BODY = 9 * 1024 * 1024;

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function handlePhoto(req, res) {
  if (!BOT_TOKEN || !CHAT_ID) return sendJson(res, 503, { ok: false, error: 'Telegram bot settings are missing.' });
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (Buffer.byteLength(raw) > MAX_BODY) return sendJson(res, 413, { ok: false, error: 'Sawirku wuu ka weyn yahay xadka la oggol yahay.' });
  }
  let body;
  try { body = JSON.parse(raw); } catch { return sendJson(res, 400, { ok: false, error: 'Codsiga sawirka ma saxna.' }); }
  const match = typeof body.photo === 'string' && body.photo.match(/^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return sendJson(res, 400, { ok: false, error: 'Nooca sawirka lama aqbalin.' });
  const image = Buffer.from(match[2], 'base64');
  if (!image.length || image.length > 6 * 1024 * 1024) return sendJson(res, 413, { ok: false, error: 'Sawirku wuu ka weyn yahay xadka la oggol yahay.' });

  const form = new FormData();
  form.append('chat_id', CHAT_ID);
  form.append('photo', new Blob([image], { type: match[1] === 'jpeg' ? 'image/jpeg' : 'image/png' }), 'camera-photo.jpg');
  const telegramResponse = await fetch('https://api.telegram.org/bot' + BOT_TOKEN + '/sendPhoto', { method: 'POST', body: form });
  const telegramResult = await telegramResponse.json().catch(() => ({}));
  if (!telegramResponse.ok || !telegramResult.ok) {
    // Never log bot tokens, image contents, or Telegram response bodies.
    console.error('Telegram sendPhoto failed with HTTP status', telegramResponse.status);
    return sendJson(res, 502, { ok: false, error: 'Telegram ma aqbalin sawirka.' });
  }
  return sendJson(res, 200, { ok: true });
}

const server = http.createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (req.method === 'POST' && pathname === '/api/send-photo') {
      if (!req.headers['content-type']?.startsWith('application/json')) return sendJson(res, 415, { ok: false, error: 'Content-Type waa inuu noqdaa JSON.' });
      return await handlePhoto(req, res);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
    const requested = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const filePath = path.resolve(ROOT, requested);
    if (!filePath.startsWith(ROOT + path.sep) && filePath !== path.join(ROOT, 'index.html')) return sendJson(res, 403, { ok: false });
    fs.readFile(filePath, (error, data) => {
      if (error) return sendJson(res, 404, { ok: false, error: 'Bogga lama helin.' });
      const type = filePath.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
      res.end(req.method === 'HEAD' ? undefined : data);
    });
  } catch {
    if (!res.headersSent) sendJson(res, 500, { ok: false, error: 'Cilad gudaha server-ka ah.' });
  }
});
server.listen(PORT, '0.0.0.0', () => console.log('Prank server listening on port', PORT));
