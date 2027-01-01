import fs from 'node:fs';
import path from 'node:path';
import { expandQuery, normalizeText, tokenize } from './vietnamese.js';
import { loadKnowledgeDirectory } from './chunker.js';

/**
 * Hybrid BM25 + Title-Boosted + Accent-Insensitive RAG Engine.
 */
export class RagEngine {
  constructor(options = {}) {
    this.k1 = options.k1 ?? 1.5;
    this.b = options.b ?? 0.75;
    this.chunks = [];
    this.files = [];
    this.docFreq = new Map();
    this.docTokens = [];
    this.titleTokens = [];
    this.avgDocLen = 1;
    this.vocabSize = 0;
    this.embeddings = [];
  }

  setEmbeddings(vectors = []) {
    this.embeddings = Array.isArray(vectors) ? vectors : [];
  }

  hasEmbeddings() {
    return this.embeddings.length === this.chunks.length && this.chunks.length > 0;
  }

  static cosineSimilarity(a, b) {
    if (!a || !b || a.length !== b.length) return 0;
    let dot = 0, na = 0, nb = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      na += a[i] * a[i];
      nb += b[i] * b[i];
    }
    return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
  }

  buildFromChunks(chunks = [], files = []) {
    this.chunks = chunks;
    this.files = files;
    this.docFreq = new Map();
    this.docTokens = [];
    this.titleTokens = [];

    let totalLen = 0;

    for (const chunk of chunks) {
      const tokens = tokenize(`${chunk.title} ${chunk.sectionPath} ${chunk.text}`, {
        removeStop: true,
        includeBigrams: true
      });
      const tTokens = new Set(tokenize(`${chunk.title} ${chunk.sectionPath}`, { removeStop: true }));

      const tf = new Map();
      for (const t of tokens) {
        tf.set(t, (tf.get(t) || 0) + 1);
      }
      for (const uniqueTerm of tf.keys()) {
        this.docFreq.set(uniqueTerm, (this.docFreq.get(uniqueTerm) || 0) + 1);
      }

      this.docTokens.push({ tf, len: tokens.length || 1 });
      this.titleTokens.push(tTokens);
      totalLen += tokens.length || 1;
    }

    this.avgDocLen = chunks.length ? totalLen / chunks.length : 1;
    this.vocabSize = this.docFreq.size;
    return this;
  }

  buildFromDirectory(dataDir) {
    const { files, chunks } = loadKnowledgeDirectory(dataDir);
    return this.buildFromChunks(chunks, files);
  }

  saveIndex(outputPath) {
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    const payload = {
      version: '2.0.0',
      generatedAt: new Date().toISOString(),
      files: this.files,
      vocabSize: this.vocabSize,
      chunks: this.chunks
    };
    fs.writeFileSync(outputPath, JSON.stringify(payload, null, 2), 'utf-8');
    return payload;
  }

  loadIndex(indexPath) {
    const raw = fs.readFileSync(indexPath, 'utf-8');
    const data = JSON.parse(raw);
    return this.buildFromChunks(data.chunks || [], data.files || []);
  }

  idf(term) {
    const N = this.chunks.length || 1;
    const df = this.docFreq.get(term) || 0;
    return Math.log(1 + (N - df + 0.5) / (df + 0.5));
  }

  search(query, topK = 4) {
    if (!query || !query.trim() || this.chunks.length === 0) {
      return [];
    }

    const expanded = expandQuery(query);
    const qTokens = tokenize(expanded, { removeStop: true, includeBigrams: true });
    const rawQueryTokens = tokenize(query, { removeStop: true });
    const normQuery = normalizeText(query);

    if (qTokens.length === 0) return [];

    const scored = [];
    let maxRawScore = 0;

    for (let i = 0; i < this.chunks.length; i++) {
      const { tf, len } = this.docTokens[i];
      const titleSet = this.titleTokens[i];
      let bm25 = 0;

      for (const term of qTokens) {
        const freq = tf.get(term) || 0;
        if (freq === 0) continue;

        const idf = this.idf(term);
        const num = freq * (this.k1 + 1);
        const den = freq + this.k1 * (1 - this.b + this.b * (len / this.avgDocLen));
        let termScore = idf * (num / den);

        // Boost if term matches section title
        if (titleSet.has(term)) {
          termScore *= 1.8;
        }
        bm25 += termScore;
      }

      // Exact phrase / substring boost on original query
      const normTitle = normalizeText(this.chunks[i].title);
      const normText = normalizeText(this.chunks[i].text);
      if (normQuery.length >= 3) {
        if (normTitle.includes(normQuery)) bm25 *= 1.5;
        else if (normText.includes(normQuery)) bm25 *= 1.2;
      }

      // Coverage bonus for original query terms
      if (rawQueryTokens.length > 0) {
        const matchedOrig = rawQueryTokens.filter(t => tf.has(t)).length;
        bm25 *= 1 + 0.35 * (matchedOrig / rawQueryTokens.length);
      }

      if (bm25 > 0.05) {
        if (bm25 > maxRawScore) maxRawScore = bm25;
        scored.push({ idx: i, rawScore: bm25 });
      }
    }

    scored.sort((a, b) => b.rawScore - a.rawScore);

    // Convert BM25 score to intuitive 0-99 confidence percentage
    const denominator = Math.max(maxRawScore, 8);
    const seen = new Set();
    const results = [];

    for (const item of scored) {
      const chunk = this.chunks[item.idx];
      if (seen.has(chunk.text)) continue;
      seen.add(chunk.text);

      const confidence = Math.min(99, Math.max(15, Math.round((item.rawScore / denominator) * 95)));
      results.push({
        ...chunk,
        score: confidence,
        rawScore: Number(item.rawScore.toFixed(3))
      });

      if (results.length >= topK) break;
    }

    return results;
  }

  hybridSearch(query, queryVector, topK = 4) {
    if (!queryVector || !this.hasEmbeddings()) {
      return this.search(query, topK);
    }

    const bm25Results = this.search(query, Math.max(topK * 2, 8));
    const bm25Map = new Map(bm25Results.map(r => [r.id, r.score / 100]));

    const scored = [];
    for (let i = 0; i < this.chunks.length; i++) {
      const chunk = this.chunks[i];
      const vecScore = Math.max(0, RagEngine.cosineSimilarity(queryVector, this.embeddings[i]));
      const lexScore = bm25Map.get(chunk.id) || 0;
      const combined = 0.65 * vecScore + 0.35 * lexScore;
      if (combined > 0.1) {
        scored.push({ chunk, combined, vecScore, lexScore });
      }
    }

    scored.sort((a, b) => b.combined - a.combined);
    return scored.slice(0, topK).map(item => ({
      ...item.chunk,
      score: Math.min(99, Math.max(20, Math.round(item.combined * 100))),
      semantic: true
    }));
  }

  getStats() {
    return {
      chunks: this.chunks.length,
      vocabSize: this.vocabSize,
      files: this.files.length,
      fileNames: this.files,
      hasSemanticEmbeddings: this.hasEmbeddings()
    };
  }
}
