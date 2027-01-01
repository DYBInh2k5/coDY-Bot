import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RagEngine } from '../core/rag-engine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const INDEX_PATH = path.join(ROOT_DIR, 'models', 'knowledge.json');

export function runTrain() {
  console.log('\n🔄 Bắt đầu index dữ liệu từ data/*.md...');
  const rag = new RagEngine();
  rag.buildFromDirectory(DATA_DIR);
  const payload = rag.saveIndex(INDEX_PATH);
  console.log(`✅ Đã index ${payload.chunks.length} chunks từ ${payload.files.length} file (${payload.vocabSize} terms)`);
  console.log(`💾 Lưu tại: models/knowledge.json\n`);
  return payload;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  runTrain();
}
