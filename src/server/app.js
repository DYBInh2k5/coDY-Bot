import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ChatService } from '../core/chat-service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '../..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const MODELS_DIR = path.join(ROOT_DIR, 'models');
const STATIC_DIR = path.join(ROOT_DIR, 'static');
const WIDGET_DIR = path.join(ROOT_DIR, 'widget');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.md': 'text/markdown; charset=utf-8'
};

export function loadEnv(envPath = path.join(ROOT_DIR, '.env')) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf-8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (key && !(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function reportErrorToSentry(err, req) {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return;
  try {
    const parsed = new URL(dsn);
    const projectId = parsed.pathname.replace(/\//g, '');
    const publicKey = parsed.username;
    const storeUrl = `${parsed.protocol}//${parsed.host}/api/${projectId}/store/`;
    fetch(storeUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${publicKey}, sentry_client=cody-bot/2.0`
      },
      body: JSON.stringify({
        event_id: crypto.randomUUID().replace(/-/g, ''),
        timestamp: new Date().toISOString(),
        level: 'error',
        platform: 'node',
        message: err?.message || String(err),
        request: { url: req?.url, method: req?.method }
      })
    }).catch(() => {});
  } catch {}
}

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function createRateLimiter({ windowMs = 60_000, maxRequests = 30 } = {}) {
  const hits = new Map();
  return ip => {
    const now = Date.now();
    const record = hits.get(ip);
    if (!record || now - record.start > windowMs) {
      hits.set(ip, { start: now, count: 1 });
      return { allowed: true, remaining: maxRequests - 1 };
    }
    record.count++;
    if (record.count > maxRequests) {
      return { allowed: false, remaining: 0 };
    }
    return { allowed: true, remaining: maxRequests - record.count };
  };
}

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

function sendJson(res, status, data) {
  setCors(res);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function serveSafeFile(res, baseDir, relPath) {
  const cleanRel = relPath.replace(/^\/+/, '').split('?')[0];
  const resolved = path.resolve(baseDir, cleanRel);
  if (!resolved.startsWith(baseDir + path.sep) && resolved !== baseDir) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
    res.writeHead(404);
    res.end('Not Found');
    return;
  }
  const ext = path.extname(resolved).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  setCors(res);
  res.writeHead(200, { 'Content-Type': contentType });
  fs.createReadStream(resolved).pipe(res);
}

function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf-8')));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

export function createAppServer(options = {}) {
  loadEnv();
  const chatService = options.chatService || new ChatService({
    dataDir: options.dataDir || DATA_DIR,
    indexPath: options.indexPath || path.join(MODELS_DIR, 'knowledge.json')
  });
  const checkChatLimit = createRateLimiter({ windowMs: 60_000, maxRequests: 40 });
  const checkLeadLimit = createRateLimiter({ windowMs: 60_000, maxRequests: 10 });

  const server = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      setCors(res);
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    try {
      // Static routes
      if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
        return serveSafeFile(res, STATIC_DIR, 'index.html');
      }
      if (req.method === 'GET' && pathname.startsWith('/static/')) {
        return serveSafeFile(res, STATIC_DIR, pathname.slice('/static/'.length));
      }
      if (req.method === 'GET' && pathname.startsWith('/widget/')) {
        return serveSafeFile(res, WIDGET_DIR, pathname.slice('/widget/'.length));
      }

      // Health & Stats
      if (req.method === 'GET' && pathname === '/api/health') {
        return sendJson(res, 200, { status: 'ok', version: '2.0.0', uptime: process.uptime() });
      }
      if (req.method === 'GET' && (pathname === '/api/stats' || pathname === '/stats')) {
        const sessionId = url.searchParams.get('sessionId') || 'default';
        return sendJson(res, 200, chatService.getStats(sessionId));
      }
      if (req.method === 'GET' && pathname === '/api/plugins') {
        return sendJson(res, 200, { plugins: chatService.plugins.list() });
      }
      if (req.method === 'GET' && pathname === '/api/analytics') {
        const dbStats = await chatService.db.getAnalytics();
        return sendJson(res, 200, {
          inMemory: chatService.getStats(),
          database: dbStats
        });
      }

      // Leads API (Hire / Interview Booking)
      if (req.method === 'GET' && pathname === '/api/leads') {
        const adminToken = process.env.ADMIN_TOKEN;
        if (adminToken && req.headers.authorization !== `Bearer ${adminToken}`) {
          return sendJson(res, 401, { error: 'Unauthorized' });
        }
        const leads = await chatService.getLeads();
        return sendJson(res, 200, { leads });
      }
      if (req.method === 'POST' && pathname === '/api/leads') {
        const limit = checkLeadLimit(getClientIp(req));
        if (!limit.allowed) {
          return sendJson(res, 429, { error: 'Quá nhiều yêu cầu, vui lòng thử lại sau 1 phút.' });
        }
        const body = await readJsonBody(req);
        const name = String(body.name || '').trim();
        const email = String(body.email || '').trim();
        const message = String(body.message || '').trim();
        if (!name || !email || !message) {
          return sendJson(res, 400, { error: 'Vui lòng điền đầy đủ Tên, Email và Nội dung.' });
        }
        const result = await chatService.createLead({
          name,
          email,
          company: String(body.company || '').trim(),
          role: String(body.role || '').trim(),
          message
        });
        return sendJson(res, 200, result);
      }

      // Knowledge API
      if (req.method === 'GET' && pathname === '/api/knowledge') {
        const files = fs.existsSync(DATA_DIR)
          ? fs.readdirSync(DATA_DIR).filter(f => f.endsWith('.md')).map(f => ({
              name: f,
              size: fs.statSync(path.join(DATA_DIR, f)).size
            }))
          : [];
        return sendJson(res, 200, { files, stats: chatService.rag.getStats() });
      }

      if (req.method === 'POST' && pathname === '/api/knowledge') {
        const adminToken = process.env.ADMIN_TOKEN;
        if (adminToken && req.headers.authorization !== `Bearer ${adminToken}`) {
          return sendJson(res, 401, { error: 'Unauthorized' });
        }
        const body = await readJsonBody(req);
        const filename = path.basename(String(body.filename || 'custom.md')).replace(/[^a-zA-Z0-9._-]/g, '_');
        const safeName = filename.endsWith('.md') ? filename : `${filename}.md`;
        const content = String(body.content || '').trim();
        if (!content) {
          return sendJson(res, 400, { error: 'Content is required' });
        }
        fs.mkdirSync(DATA_DIR, { recursive: true });
        fs.writeFileSync(path.join(DATA_DIR, safeName), content, 'utf-8');
        const stats = chatService.loadKnowledge();
        return sendJson(res, 200, { ok: true, file: safeName, stats });
      }

      if (req.method === 'POST' && pathname === '/api/knowledge/reindex') {
        const stats = chatService.loadKnowledge();
        return sendJson(res, 200, { ok: true, stats });
      }

      if (req.method === 'POST' && pathname === '/api/knowledge/embed') {
        const body = await readJsonBody(req);
        const result = await chatService.buildSemanticEmbeddings(body.llmConfig || null);
        return sendJson(res, result.ok ? 200 : 400, result);
      }

      // Chat endpoint
      if (req.method === 'POST' && (pathname === '/api/chat' || pathname === '/chat')) {
        const limit = checkChatLimit(getClientIp(req));
        if (!limit.allowed) {
          return sendJson(res, 429, { error: 'Bạn đang gửi quá nhanh, vui lòng đợi vài giây.' });
        }
        const body = await readJsonBody(req);
        const result = await chatService.ask(body.message || '', {
          sessionId: body.sessionId || 'default',
          topK: body.topK || 3,
          llmOverride: body.llmConfig || null
        });
        return sendJson(res, 200, result);
      }

      // Streaming SSE Chat endpoint
      if (req.method === 'POST' && pathname === '/api/chat/stream') {
        const limit = checkChatLimit(getClientIp(req));
        if (!limit.allowed) {
          return sendJson(res, 429, { error: 'Bạn đang gửi quá nhanh, vui lòng đợi vài giây.' });
        }
        const body = await readJsonBody(req);
        const result = await chatService.ask(body.message || '', {
          sessionId: body.sessionId || 'default',
          topK: body.topK || 3,
          llmOverride: body.llmConfig || null
        });

        setCors(res);
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive'
        });

        const tokens = result.reply.split(/(\s+)/);
        let i = 0;
        const timer = setInterval(() => {
          if (i >= tokens.length) {
            res.write(`event: done\ndata: ${JSON.stringify({
              id: result.id,
              sources: result.sources,
              confidence: result.confidence,
              mode: result.mode,
              plugin: result.plugin,
              time: result.time
            })}\n\n`);
            clearInterval(timer);
            res.end();
            return;
          }
          const chunk = tokens.slice(i, i + 3).join('');
          i += 3;
          res.write(`event: token\ndata: ${JSON.stringify({ token: chunk })}\n\n`);
        }, 12);

        req.on('close', () => clearInterval(timer));
        return;
      }

      // Clear & Feedback
      if (req.method === 'POST' && (pathname === '/api/clear' || pathname === '/clear')) {
        const body = await readJsonBody(req);
        return sendJson(res, 200, chatService.clearSession(body.sessionId || 'default'));
      }

      if (req.method === 'POST' && pathname === '/api/feedback') {
        const body = await readJsonBody(req);
        const feedback = chatService.recordFeedback(body.vote);
        return sendJson(res, 200, { ok: true, feedback });
      }

      return sendJson(res, 404, { error: 'Not Found' });
    } catch (err) {
      reportErrorToSentry(err, req);
      return sendJson(res, err.message === 'Invalid JSON' ? 400 : 500, {
        error: err.message || 'Internal Server Error'
      });
    }
  });

  return { server, chatService };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  loadEnv();
  const port = Number(process.env.PORT || 5000);
  const host = process.env.HOST || '0.0.0.0';
  const { server, chatService } = createAppServer();
  server.listen(port, host, () => {
    const stats = chatService.rag.getStats();
    console.log(`\n🤖 coDY Bot v2.0 Server running at http://localhost:${port}`);
    console.log(`📚 Indexed ${stats.chunks} chunks from ${stats.files} file(s) (${stats.vocabSize} terms)`);
    console.log(`🧩 Loaded ${chatService.plugins.list().length} plugins`);
    console.log(`🔌 Widget script: http://localhost:${port}/widget/cody-widget.js\n`);
  });
}
