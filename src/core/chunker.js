import fs from 'node:fs';
import path from 'node:path';

/**
 * Clean markdown syntax for search indexing while preserving readable structure.
 */
export function cleanMarkdown(md = '') {
  return md
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/\[(.+?)\]\((.+?)\)/g, '$1 ($2)')
    .replace(/`(.+?)`/g, '$1')
    .replace(/^---+\s*$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Parse a markdown file into structured, context-rich chunks.
 * Supports #, ##, and ### heading hierarchy.
 */
export function chunkMarkdown(rawContent, filename, maxWords = 160, overlapWords = 25) {
  const lines = rawContent.split(/\r?\n/);
  const sections = [];

  let h1 = '';
  let h2 = '';
  let h3 = '';
  let buffer = [];

  const flush = () => {
    const raw = buffer.join('\n').trim();
    buffer = [];
    if (!raw) return;

    const clean = cleanMarkdown(raw);
    if (clean.length < 20) return;

    const title = h3 || h2 || h1 || filename.replace(/\.md$/i, '');
    const sectionPath = [h1, h2, h3].filter(Boolean).join(' > ');

    sections.push({
      file: filename,
      title,
      sectionPath,
      raw,
      text: clean
    });
  };

  for (const line of lines) {
    const m1 = line.match(/^#\s+(.+)/);
    const m2 = line.match(/^##\s+(.+)/);
    const m3 = line.match(/^###\s+(.+)/);

    if (m1) {
      flush();
      h1 = m1[1].trim();
      h2 = '';
      h3 = '';
    } else if (m2) {
      flush();
      h2 = m2[1].trim();
      h3 = '';
    } else if (m3) {
      flush();
      h3 = m3[1].trim();
    } else {
      buffer.push(line);
    }
  }
  flush();

  const chunks = [];
  let idx = 0;

  for (const sec of sections) {
    const words = sec.text.split(/\s+/);
    if (words.length <= maxWords) {
      chunks.push({
        id: `${filename}#${++idx}`,
        ...sec,
        wordCount: words.length
      });
    } else {
      const step = Math.max(1, maxWords - overlapWords);
      for (let i = 0; i < words.length; i += step) {
        const slice = words.slice(i, i + maxWords).join(' ');
        if (slice.trim().length > 20) {
          chunks.push({
            id: `${filename}#${++idx}`,
            file: sec.file,
            title: sec.title,
            sectionPath: sec.sectionPath,
            raw: slice,
            text: slice,
            wordCount: slice.split(/\s+/).length
          });
        }
        if (i + maxWords >= words.length) break;
      }
    }
  }

  return chunks;
}

/**
 * Load and chunk all .md files from a directory.
 */
export function loadKnowledgeDirectory(dataDir) {
  if (!fs.existsSync(dataDir)) {
    return { files: [], chunks: [] };
  }

  const files = fs
    .readdirSync(dataDir)
    .filter(f => f.toLowerCase().endsWith('.md'))
    .sort();

  const chunks = [];
  for (const file of files) {
    const fullPath = path.join(dataDir, file);
    const raw = fs.readFileSync(fullPath, 'utf-8');
    chunks.push(...chunkMarkdown(raw, file));
  }

  return { files, chunks };
}
