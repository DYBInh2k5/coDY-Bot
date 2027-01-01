import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { removeAccents, tokenize, expandQuery } from '../src/core/vietnamese.js';
import { chunkMarkdown } from '../src/core/chunker.js';
import { RagEngine } from '../src/core/rag-engine.js';
import { ChatService } from '../src/core/chat-service.js';
import { createAppServer } from '../src/server/app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');

test('Vietnamese normalization & query expansion', () => {
  assert.equal(removeAccents('Võ Duy Bình'), 'Vo Duy Binh');
  const tokens = tokenize('Kỹ năng React và Next.js');
  assert.ok(tokens.includes('react'));
  assert.ok(tokens.includes('next.js'));
  assert.ok(expandQuery('skills của Bình').includes('ky nang'));
});

test('Markdown chunker preserves heading hierarchy', () => {
  const md = `# Hồ sơ\n\n## Kỹ năng\n\n### Frontend\nReact, Next.js, TailwindCSS\n`;
  const chunks = chunkMarkdown(md, 'test.md');
  assert.equal(chunks.length, 1);
  assert.equal(chunks[0].title, 'Frontend');
  assert.equal(chunks[0].sectionPath, 'Hồ sơ > Kỹ năng > Frontend');
});

test('RagEngine finds relevant chunks with accented and unaccented queries', () => {
  const rag = new RagEngine().buildFromDirectory(DATA_DIR);
  const res1 = rag.search('Võ Duy Bình học trường nào?', 3);
  const res2 = rag.search('vo duy binh hoc truong nao', 3);
  assert.ok(res1.length > 0);
  assert.ok(res2.length > 0);
  assert.ok(res1[0].text.includes('Hoa Sen') || res1.some(r => r.text.includes('Hoa Sen')));
  assert.ok(res2[0].text.includes('Hoa Sen') || res2.some(r => r.text.includes('Hoa Sen')));
});

test('RagEngine hybridSearch combines vector & BM25 scores', () => {
  const rag = new RagEngine().buildFromChunks([
    { id: '1', file: 'a.md', title: 'Alpha', sectionPath: 'Alpha', text: 'Nodejs backend express', raw: 'Nodejs backend express' },
    { id: '2', file: 'a.md', title: 'Beta', sectionPath: 'Beta', text: 'Python machine learning', raw: 'Python machine learning' }
  ], ['a.md']);
  rag.setEmbeddings([
    [0.1, 0.9],
    [0.95, 0.05]
  ]);
  const results = rag.hybridSearch('machine learning', [1.0, 0.0], 2);
  assert.equal(results[0].id, '2');
  assert.equal(results[0].semantic, true);
});

test('ChatService plugins & session isolation work', async () => {
  const bot = new ChatService({ dataDir: DATA_DIR });

  const helpRes = await bot.ask('/help', { sessionId: 's1' });
  assert.equal(helpRes.plugin, 'slash-commands');
  assert.ok(helpRes.reply.includes('/stats'));

  const calcRes = await bot.ask('= (10 + 5) * 2', { sessionId: 's1' });
  assert.equal(calcRes.plugin, 'datetime-calc');
  assert.ok(calcRes.reply.includes('30'));

  const cvRes = await bot.ask('/cv', { sessionId: 's1' });
  assert.equal(cvRes.plugin, 'resume-export');
  assert.ok(cvRes.reply.includes('CV Tóm tắt'));

  const projRes = await bot.ask('/projects python', { sessionId: 's1' });
  assert.equal(projRes.plugin, 'project-explorer');
  assert.ok(projRes.reply.includes('Vittel AI RACE 2026'));

  const musicRes = await bot.ask('/music', { sessionId: 's1' });
  assert.equal(musicRes.plugin, 'music-showcase');
  assert.ok(musicRes.reply.includes('FL Studio'));

  const graphRes = await bot.ask('/graph python', { sessionId: 's1' });
  assert.equal(graphRes.plugin, 'knowledge-graph');
  assert.ok(graphRes.reply.includes('BTS Digital Twin'));

  const jdRes = await bot.ask('/jd Tuyển IT PM BA Scrum Jira PRD React PostgreSQL', { sessionId: 's1' });
  assert.equal(jdRes.plugin, 'jd-fit');
  assert.ok(jdRes.reply.includes('Đánh giá mức độ phù hợp JD'));

  const hireRes = await bot.ask('/hire', { sessionId: 's1' });
  assert.equal(hireRes.plugin, 'hire-lead');
  assert.ok(hireRes.reply.includes('Phỏng vấn') || hireRes.reply.includes('phỏng vấn'));

  await bot.ask('Dự án nổi bật?', { sessionId: 's2' });
  assert.equal(bot.getSession('s1').history.length, 16);
  assert.equal(bot.getSession('s2').history.length, 2);

  bot.clearSession('s1');
  assert.equal(bot.getSession('s1').history.length, 0);
  assert.equal(bot.getSession('s2').history.length, 2);
});

test('HTTP Server API endpoints & security checks', async () => {
  const { server } = createAppServer({ dataDir: DATA_DIR });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const health = await fetch(`${base}/api/health`).then(r => r.json());
    assert.equal(health.status, 'ok');

    const stats = await fetch(`${base}/api/stats`).then(r => r.json());
    assert.ok(stats.chunks > 0);
    assert.ok(stats.plugins.length >= 4);

    const chat = await fetch(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Liên hệ Bình qua đâu?', sessionId: 'http-test' })
    }).then(r => r.json());
    assert.ok(chat.reply.includes('hoasen.edu.vn'));

    const widget = await fetch(`${base}/widget/cody-widget.js`);
    assert.equal(widget.status, 200);

    const leadRes = await fetch(`${base}/api/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'HR Test', email: 'hr@example.com', company: 'TechCo', role: 'BA', message: 'Invite for interview' })
    }).then(r => r.json());
    assert.equal(leadRes.ok, true);

    const analyticsRes = await fetch(`${base}/api/analytics`).then(r => r.json());
    assert.ok(analyticsRes.inMemory.chunks > 0);

    // Path traversal protection
    const traversal = await fetch(`${base}/static/../package.json`);
    assert.ok(traversal.status === 403 || traversal.status === 404);
  } finally {
    server.close();
  }
});
