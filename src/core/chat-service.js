import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { RagEngine } from './rag-engine.js';
import { LLMProvider } from './llm-provider.js';
import { NeonDatabase } from './db.js';
import { PluginRegistry } from '../plugins/registry.js';
import { slashCommandsPlugin } from '../plugins/builtin/slash-commands.js';
import { datetimeCalcPlugin } from '../plugins/builtin/datetime-calc.js';
import { githubLivePlugin } from '../plugins/builtin/github-live.js';
import { profileCardPlugin } from '../plugins/builtin/profile-card.js';
import { projectExplorerPlugin } from '../plugins/builtin/project-explorer.js';
import { resumeExportPlugin } from '../plugins/builtin/resume-export.js';
import { musicShowcasePlugin } from '../plugins/builtin/music-showcase.js';
import { knowledgeGraphPlugin } from '../plugins/builtin/knowledge-graph.js';
import { jdFitPlugin } from '../plugins/builtin/jd-fit.js';
import { hireLeadPlugin } from '../plugins/builtin/hire-lead.js';

export class ChatService {
  constructor({ dataDir, indexPath, llmConfig = {}, databaseUrl = '' } = {}) {
    this.dataDir = dataDir;
    this.indexPath = indexPath;
    this.rag = new RagEngine();
    this.llm = new LLMProvider(llmConfig);
    this.db = new NeonDatabase(databaseUrl);
    this.plugins = new PluginRegistry();
    this.sessions = new Map();
    this.analytics = {
      totalQueries: 0,
      feedback: { up: 0, down: 0 },
      topTopics: new Map()
    };

    this._registerDefaultPlugins();
    this.loadKnowledge();
  }

  _registerDefaultPlugins() {
    this.plugins
      .register(slashCommandsPlugin)
      .register(resumeExportPlugin)
      .register(hireLeadPlugin)
      .register(jdFitPlugin)
      .register(datetimeCalcPlugin)
      .register(projectExplorerPlugin)
      .register(githubLivePlugin)
      .register(musicShowcasePlugin)
      .register(knowledgeGraphPlugin)
      .register(profileCardPlugin);
  }

  loadKnowledge() {
    if (this.dataDir) {
      this.rag.buildFromDirectory(this.dataDir);
      if (this.indexPath) {
        try {
          this.rag.saveIndex(this.indexPath);
        } catch {
          // Ignore on read-only serverless filesystems (e.g., Vercel)
        }
      }
    } else if (this.indexPath) {
      this.rag.loadIndex(this.indexPath);
    }

    if (this.indexPath) {
      const embPath = path.join(path.dirname(this.indexPath), 'embeddings.json');
      if (fs.existsSync(embPath)) {
        try {
          const embData = JSON.parse(fs.readFileSync(embPath, 'utf-8'));
          if (Array.isArray(embData.vectors) && embData.vectors.length === this.rag.chunks.length) {
            this.rag.setEmbeddings(embData.vectors);
          }
        } catch {}
      }
    }
    return this.rag.getStats();
  }

  async buildSemanticEmbeddings(llmOverride = null) {
    const activeLlm = llmOverride ? new LLMProvider(llmOverride) : this.llm;
    const texts = this.rag.chunks.map(c => `${c.sectionPath || c.title}\n${c.text}`);
    const vectors = await activeLlm.embedBatch(texts);
    if (!vectors || vectors.length !== this.rag.chunks.length) {
      // Persist asynchronously to Neon Postgres if configured
    if (this.db.isConfigured()) {
      this.db.saveMessage({ sessionId, role: 'user', content: cleanQuery, mode: 'user', confidence: 100 }).catch(() => {});
      this.db.saveMessage({ sessionId, role: 'bot', content: finalReply, mode: generated.mode, confidence }).catch(() => {});
    }

    return { ok: false, error: 'Cần cấu hình GEMINI_API_KEY để tạo Gemini embeddings.' };
    }
    this.rag.setEmbeddings(vectors);
    if (this.indexPath) {
      const embPath = path.join(path.dirname(this.indexPath), 'embeddings.json');
      fs.mkdirSync(path.dirname(embPath), { recursive: true });
      fs.writeFileSync(embPath, JSON.stringify({ model: 'gemini-embedding-001', vectors }), 'utf-8');
    }
    // Persist asynchronously to Neon Postgres if configured
    if (this.db.isConfigured()) {
      this.db.saveMessage({ sessionId, role: 'user', content: cleanQuery, mode: 'user', confidence: 100 }).catch(() => {});
      this.db.saveMessage({ sessionId, role: 'bot', content: finalReply, mode: generated.mode, confidence }).catch(() => {});
    }

    return { ok: true, count: vectors.length };
  }

  getSession(sessionId = 'default') {
    if (!this.sessions.has(sessionId)) {
      this.sessions.set(sessionId, {
        id: sessionId,
        createdAt: new Date().toISOString(),
        history: []
      });
    }
    return this.sessions.get(sessionId);
  }

  clearSession(sessionId = 'default') {
    this.sessions.set(sessionId, {
      id: sessionId,
      createdAt: new Date().toISOString(),
      history: []
    });
    // Persist asynchronously to Neon Postgres if configured
    if (this.db.isConfigured()) {
      this.db.saveMessage({ sessionId, role: 'user', content: cleanQuery, mode: 'user', confidence: 100 }).catch(() => {});
      this.db.saveMessage({ sessionId, role: 'bot', content: finalReply, mode: generated.mode, confidence }).catch(() => {});
    }

    return { ok: true, sessionId };
  }

  async ask(query, { sessionId = 'default', topK = 3, llmOverride = null } = {}) {
    const cleanQuery = String(query || '').trim();
    if (!cleanQuery) {
      // Persist asynchronously to Neon Postgres if configured
    if (this.db.isConfigured()) {
      this.db.saveMessage({ sessionId, role: 'user', content: cleanQuery, mode: 'user', confidence: 100 }).catch(() => {});
      this.db.saveMessage({ sessionId, role: 'bot', content: finalReply, mode: generated.mode, confidence }).catch(() => {});
    }

    return {
        id: crypto.randomUUID(),
        reply: 'Vui lòng nhập câu hỏi của bạn.',
        sources: [],
        confidence: 0,
        mode: 'validation'
      };
    }

    const session = this.getSession(sessionId);
    const ts = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

    this.analytics.totalQueries++;

    const pluginResult = await this.plugins.run(cleanQuery, {
      rag: this.rag,
      llm: llmOverride ? new LLMProvider(llmOverride) : this.llm,
      plugins: this.plugins,
      history: session.history,
      sessionId
    });

    const activeLlm = llmOverride ? new LLMProvider(llmOverride) : this.llm;

    let chunks = [];
    if (!pluginResult?.overrideReply) {
      if (this.rag.hasEmbeddings() && activeLlm.provider === 'gemini' && activeLlm.apiKey) {
        const qVec = await activeLlm.embedQuery(cleanQuery);
        chunks = this.rag.hybridSearch(cleanQuery, qVec, topK);
      } else {
        chunks = this.rag.search(cleanQuery, topK);
      }
    }

    const generated = await activeLlm.generate(cleanQuery, chunks, session.history, pluginResult);

    // Combine plugin enrichment + RAG when in offline mode and both exist
    let finalReply = generated.reply;
    if (
      !pluginResult?.overrideReply &&
      pluginResult?.reply &&
      generated.mode.startsWith('offline') &&
      chunks.length > 0
    ) {
      finalReply = `${pluginResult.reply}\n\n---\n\n${generated.reply}`;
    }

    const sources = [...new Set(chunks.map(c => c.title).filter(Boolean))];
    for (const s of sources) {
      this.analytics.topTopics.set(s, (this.analytics.topTopics.get(s) || 0) + 1);
    }

    const confidence = pluginResult?.overrideReply
      ? 100
      : chunks.length > 0
        ? chunks[0].score
        : pluginResult?.reply
          ? 90
          : 0;

    const msgId = crypto.randomUUID();
    session.history.push({ role: 'user', content: cleanQuery, time: ts });
    session.history.push({
      id: msgId,
      role: 'bot',
      content: finalReply,
      time: ts,
      sources,
      confidence,
      mode: generated.mode,
      plugin: pluginResult?.plugin || null
    });

    // Cap session history to last 100 messages
    if (session.history.length > 100) {
      session.history = session.history.slice(-100);
    }

    // Persist asynchronously to Neon Postgres if configured
    if (this.db.isConfigured()) {
      this.db.saveMessage({ sessionId, role: 'user', content: cleanQuery, mode: 'user', confidence: 100 }).catch(() => {});
      this.db.saveMessage({ sessionId, role: 'bot', content: finalReply, mode: generated.mode, confidence }).catch(() => {});
    }

    return {
      id: msgId,
      sessionId,
      reply: finalReply,
      sources,
      confidence,
      mode: generated.mode,
      plugin: pluginResult?.plugin || null,
      time: ts
    };
  }

  recordFeedback(vote) {
    if (vote === 'up') this.analytics.feedback.up++;
    else if (vote === 'down') this.analytics.feedback.down++;
    if (this.db.isConfigured() && (vote === 'up' || vote === 'down')) {
      this.db.saveFeedback(vote).catch(() => {});
    }
    return this.analytics.feedback;
  }

  async createLead(lead) {
    const saved = this.db.isConfigured() ? await this.db.saveLead(lead) : null;
    const webhookUrl = process.env.LEAD_WEBHOOK_URL;
    if (webhookUrl) {
      fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: `📩 **New Lead on coDY Bot**\n- **Name:** ${lead.name}\n- **Email:** ${lead.email}\n- **Company:** ${lead.company || 'N/A'}\n- **Role:** ${lead.role || 'N/A'}\n- **Message:** ${lead.message}`
        })
      }).catch(() => {});
    }
    return {
      ok: true,
      persisted: Boolean(saved),
      id: saved?.rows?.[0]?.id || null
    };
  }

  async getLeads() {
    return this.db.isConfigured() ? this.db.getLeads() : [];
  }

  getStats(sessionId = 'default') {
    const ragStats = this.rag.getStats();
    const session = this.getSession(sessionId);
    const topTopics = [...this.analytics.topTopics.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([topic, count]) => ({ topic, count }));

    // Persist asynchronously to Neon Postgres if configured
    if (this.db.isConfigured()) {
      this.db.saveMessage({ sessionId, role: 'user', content: cleanQuery, mode: 'user', confidence: 100 }).catch(() => {});
      this.db.saveMessage({ sessionId, role: 'bot', content: finalReply, mode: generated.mode, confidence }).catch(() => {});
    }

    return {
      ...ragStats,
      messages: session.history.length,
      sessions: this.sessions.size,
      totalQueries: this.analytics.totalQueries,
      feedback: this.analytics.feedback,
      topTopics,
      llmMode: this.llm.isConfigured() ? this.llm.provider : 'offline-rag',
      dbConnected: this.db.isConfigured(),
      plugins: this.plugins.list()
    };
  }
}
