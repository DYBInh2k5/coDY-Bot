import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadKnowledgeDirectory } from '../core/chunker.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const STATIC_BUNDLE = path.join(ROOT_DIR, 'static', 'knowledge-bundle.js');

/**
 * Generates static/knowledge-bundle.js from data/*.md so GitHub Pages / offline mode
 * stays 100% synchronized with the Markdown knowledge base.
 */
export function buildPagesBundle() {
  const { files, chunks } = loadKnowledgeDirectory(DATA_DIR);
  const minimalChunks = chunks.map(c => ({
    id: c.id,
    file: c.file,
    title: c.title,
    sectionPath: c.sectionPath,
    raw: c.raw,
    text: c.text
  }));

  const jsContent = `// Auto-generated from data/*.md by src/cli/build-pages.js — DO NOT EDIT MANUALLY
window.CODY_KNOWLEDGE = ${JSON.stringify({ generatedAt: new Date().toISOString(), files, chunks: minimalChunks }, null, 2)};
`;

  fs.mkdirSync(path.dirname(STATIC_BUNDLE), { recursive: true });
  fs.writeFileSync(STATIC_BUNDLE, jsContent, 'utf-8');
  console.log(`📦 Đã đồng bộ ${minimalChunks.length} chunks từ ${files.length} file vào static/knowledge-bundle.js`);
  return { files, count: minimalChunks.length };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  buildPagesBundle();
}
