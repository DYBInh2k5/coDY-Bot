#!/usr/bin/env node
import fs from 'node:fs';
import readline from 'node:readline';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ChatService } from '../src/core/chat-service.js';
import { createAppServer, loadEnv } from '../src/server/app.js';
import { runTrain } from '../src/cli/train.js';
import { buildPagesBundle } from '../src/cli/build-pages.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

loadEnv(path.join(ROOT_DIR, '.env'));

function printHelp() {
  console.log(`
🤖 coDY Bot CLI v2.0.0 — Hệ thống AI Knowledge & Chat toàn diện

Cách dùng:
  cody ask "<câu hỏi>"          Hỏi một câu trực tiếp trên terminal
  cody chat                     Mở phiên chat tương tác (REPL)
  cody serve [port]             Khởi động Web UI & API server (mặc định 5000)
  cody train                    Index lại toàn bộ file .md trong data/
  cody embed                    Tạo Gemini vector embeddings (cần GEMINI_API_KEY)
  cody build                    Đồng bộ tri thức ra static/knowledge-bundle.js (GitHub Pages)
  cody add <path/to/file.md>    Import file .md vào data/ và tự động re-index
  cody export-cv [output.md]    Xuất CV tóm tắt chuẩn Markdown
  cody plugin list              Liệt kê các plugins đang kích hoạt
  cody plugin create <name>     Tạo template plugin mới trong src/plugins/custom/
  cody doctor                   Kiểm tra sức khỏe toàn bộ hệ thống
  cody stats                    Xem thống kê tri thức & plugins
  cody help                     Hiển thị hướng dẫn này
`);
}

function getChatService() {
  return new ChatService({
    dataDir: path.join(ROOT_DIR, 'data'),
    indexPath: path.join(ROOT_DIR, 'models', 'knowledge.json')
  });
}

function runDoctor() {
  console.log('\n🩺 coDY Bot System Doctor\n');
  const nodeMajor = Number(process.versions.node.split('.')[0]);
  console.log(`- Node.js: ${process.versions.node} ${nodeMajor >= 20 ? '✅' : '⚠️ (Cần >= 20)'}`);

  const dataDir = path.join(ROOT_DIR, 'data');
  const mdFiles = fs.existsSync(dataDir) ? fs.readdirSync(dataDir).filter(f => f.endsWith('.md')) : [];
  console.log(`- Knowledge Base (data/*.md): ${mdFiles.length} file(s) ${mdFiles.length ? '✅' : '❌'}`);

  const indexExists = fs.existsSync(path.join(ROOT_DIR, 'models', 'knowledge.json'));
  console.log(`- Indexed Knowledge (models/knowledge.json): ${indexExists ? '✅' : '⚠️ Chưa chạy train'}`);

  const bundleExists = fs.existsSync(path.join(ROOT_DIR, 'static', 'knowledge-bundle.js'));
  console.log(`- GitHub Pages Bundle (static/knowledge-bundle.js): ${bundleExists ? '✅' : '⚠️ Chưa chạy build'}`);

  const extManifest = path.join(ROOT_DIR, 'extension', 'manifest.json');
  console.log(`- Browser Extension (extension/manifest.json): ${fs.existsSync(extManifest) ? '✅' : '❌'}`);

  const widgetExists = fs.existsSync(path.join(ROOT_DIR, 'widget', 'cody-widget.js'));
  console.log(`- Embeddable Widget (widget/cody-widget.js): ${widgetExists ? '✅' : '❌'}`);

  const llm = process.env.LLM_PROVIDER || 'offline-rag';
  console.log(`- LLM Provider: ${llm} ✅\n`);
}

function scaffoldPlugin(rawName) {
  const safeName = String(rawName || '').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-+|-+$/g, '');
  if (!safeName) {
    console.error('❌ Vui lòng nhập tên plugin hợp lệ. Ví dụ: cody plugin create weather');
    process.exit(1);
  }
  const customDir = path.join(ROOT_DIR, 'src', 'plugins', 'custom');
  fs.mkdirSync(customDir, { recursive: true });
  const target = path.join(customDir, `${safeName}.js`);
  if (fs.existsSync(target)) {
    console.error(`❌ Plugin đã tồn tại: ${target}`);
    process.exit(1);
  }

  const varName = safeName.replace(/-([a-z])/g, (_, c) => c.toUpperCase()) + 'Plugin';
  const template = `export const ${varName} = {
  name: '${safeName}',
  version: '1.0.0',
  description: 'Custom plugin: ${safeName}',
  priority: 50,
  triggers: ['/${safeName}'],

  match(query) {
    return query.trim().toLowerCase().startsWith('/${safeName}');
  },

  async execute(query, ctx) {
    return {
      overrideReply: true,
      reply: \`### 🧩 Plugin ${safeName}\\nBạn vừa gọi lệnh với nội dung: \\\`\${query}\\\`\`
    };
  }
};
`;
  fs.writeFileSync(target, template, 'utf-8');
  console.log(`✅ Đã tạo plugin tại: src/plugins/custom/${safeName}.js`);
  console.log(`   Đăng ký plugin trong src/core/chat-service.js để kích hoạt.\n`);
}

async function main() {
  const [cmd = 'help', ...args] = process.argv.slice(2);

  if (cmd === 'help' || cmd === '--help' || cmd === '-h') {
    printHelp();
    return;
  }

  if (cmd === 'doctor') {
    runDoctor();
    return;
  }

  if (cmd === 'train') {
    runTrain();
    return;
  }

  if (cmd === 'embed') {
    const bot = getChatService();
    const res = await bot.buildSemanticEmbeddings();
    if (res.ok) {
      console.log(`✅ Đã tạo ${res.count} Gemini vector embeddings tại models/embeddings.json`);
    } else {
      console.error(`❌ ${res.error}`);
      process.exit(1);
    }
    return;
  }

  if (cmd === 'build') {
    runTrain();
    buildPagesBundle();
    return;
  }

  if (cmd === 'add') {
    const srcFile = args[0];
    if (!srcFile || !fs.existsSync(srcFile)) {
      console.error('❌ Không tìm thấy file nguồn. Ví dụ: cody add ./notes.md');
      process.exit(1);
    }
    const baseName = path.basename(srcFile);
    const destName = baseName.endsWith('.md') ? baseName : `${baseName}.md`;
    const destPath = path.join(ROOT_DIR, 'data', destName);
    fs.copyFileSync(srcFile, destPath);
    console.log(`📥 Đã import ${destName} vào data/`);
    runTrain();
    buildPagesBundle();
    return;
  }

  if (cmd === 'export-cv') {
    const bot = getChatService();
    const res = await bot.ask('/cv', { sessionId: 'cli-cv' });
    const outFile = args[0];
    if (outFile) {
      fs.writeFileSync(outFile, res.reply, 'utf-8');
      console.log(`✅ Đã xuất CV ra ${outFile}`);
    } else {
      console.log('\n' + res.reply + '\n');
    }
    return;
  }

  if (cmd === 'serve') {
    const port = Number(args[0] || process.env.PORT || 5000);
    const { server, chatService } = createAppServer();
    server.listen(port, '0.0.0.0', () => {
      const s = chatService.rag.getStats();
      console.log(`\n🌐 coDY Bot Web UI: http://localhost:${port}`);
      console.log(`📚 ${s.chunks} chunks · ${s.vocabSize} terms · ${chatService.plugins.list().length} plugins\n`);
    });
    return;
  }

  if (cmd === 'stats') {
    const bot = getChatService();
    console.log(JSON.stringify(bot.getStats(), null, 2));
    return;
  }

  if (cmd === 'plugins' || (cmd === 'plugin' && (args[0] === 'list' || !args[0]))) {
    const bot = getChatService();
    console.log('\n🧩 Plugins đang kích hoạt:');
    for (const p of bot.plugins.list()) {
      console.log(`  - ${p.name} (v${p.version}): ${p.description}`);
    }
    console.log('');
    return;
  }

  if (cmd === 'plugin' && args[0] === 'create') {
    scaffoldPlugin(args[1]);
    return;
  }

  if (cmd === 'ask') {
    const query = args.join(' ').trim();
    if (!query) {
      console.error('❌ Vui lòng nhập câu hỏi. Ví dụ: cody ask "Kỹ năng của Bình?"');
      process.exit(1);
    }
    const bot = getChatService();
    const res = await bot.ask(query, { sessionId: 'cli-once' });
    console.log(`\n🤖 coDY Bot (${res.mode} · độ khớp ${res.confidence}%):\n`);
    console.log(res.reply);
    if (res.sources.length) {
      console.log(`\n📂 Nguồn: ${res.sources.join(', ')}`);
    }
    console.log('');
    return;
  }

  if (cmd === 'chat') {
    const bot = getChatService();
    const stats = bot.rag.getStats();
    console.log(`\n🤖 coDY Bot Interactive CLI (${stats.chunks} chunks · gõ /help hoặc exit để thoát)\n`);

    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      prompt: '🙋 Bạn > '
    });

    rl.prompt();
    rl.on('line', async line => {
      const input = line.trim();
      if (!input) {
        rl.prompt();
        return;
      }
      if (input === 'exit' || input === 'quit') {
        rl.close();
        return;
      }
      const res = await bot.ask(input, { sessionId: 'cli-repl' });
      console.log(`\n🤖 coDY (${res.confidence}% · ${res.mode}):\n${res.reply}\n`);
      rl.prompt();
    });
    rl.on('close', () => {
      console.log('\n👋 Tạm biệt!');
      process.exit(0);
    });
    return;
  }

  console.error(`❌ Lệnh không hợp lệ: ${cmd}`);
  printHelp();
  process.exit(1);
}

main().catch(err => {
  console.error('❌ Lỗi:', err.message);
  process.exit(1);
});
