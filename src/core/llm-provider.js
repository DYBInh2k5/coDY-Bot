/**
 * Multi-provider LLM Synthesis Layer (Gemini, OpenAI, Groq, Ollama)
 * with graceful fallback to Offline Extractive Synthesis.
 */

const SYSTEM_PROMPT = `Bạn là coDY Bot — trợ lý AI chính thức của Võ Duy Bình (coDY), Full Stack Developer & AI Specialist.
Quy tắc trả lời:
1. Chỉ sử dụng thông tin được cung cấp trong [NGỮ CẢNH] và [PLUGIN DATA] để trả lời chính xác, không bịa đặt.
2. Trả lời tự nhiên, súc tích, thân thiện, định dạng Markdown rõ ràng (bullet points, bold, clickable links).
3. Nếu câu hỏi bằng tiếng Anh, trả lời bằng tiếng Anh; nếu bằng tiếng Việt, trả lời bằng tiếng Việt.
4. Nếu không có thông tin trong ngữ cảnh, hãy nói rõ và gợi ý các chủ đề có sẵn (kỹ năng, dự án, chứng chỉ, liên hệ, sở thích, âm nhạc).`;

export class LLMProvider {
  constructor(config = {}) {
    this.provider = (config.provider || process.env.LLM_PROVIDER || (process.env.GEMINI_API_KEY ? 'gemini' : '')).toLowerCase().trim();
    this.apiKey = config.apiKey || process.env.LLM_API_KEY || process.env.GEMINI_API_KEY || '';
    this.model = config.model || process.env.LLM_MODEL || '';
    this.ollamaUrl = config.ollamaUrl || process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
  }

  isConfigured() {
    if (this.provider === 'ollama') return true;
    return Boolean(this.provider && this.apiKey);
  }

  async embedQuery(text) {
    if (this.provider !== 'gemini' || !this.apiKey) return null;
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent?key=${this.apiKey}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'models/gemini-embedding-001',
          content: { parts: [{ text }] }
        })
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data.embedding?.values || null;
    } catch {
      return null;
    }
  }

  async embedBatch(texts = []) {
    if (this.provider !== 'gemini' || !this.apiKey || !texts.length) return null;
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:batchEmbedContents?key=${this.apiKey}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requests: texts.map(t => ({
            model: 'models/gemini-embedding-001',
            content: { parts: [{ text: t }] }
          }))
        })
      });
      if (!res.ok) return null;
      const data = await res.json();
      return (data.embeddings || []).map(e => e.values);
    } catch {
      return null;
    }
  }

  buildPrompt(query, chunks, history = [], pluginContext = '') {
    const contextText = chunks.length
      ? chunks.map((c, i) => `### [${i + 1}] ${c.sectionPath || c.title} (${c.file})\n${c.raw || c.text}`).join('\n\n')
      : 'Không tìm thấy đoạn thông tin phù hợp.';

    const recentHistory = history
      .slice(-6)
      .map(m => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
      .join('\n');

    return [
      '[NGỮ CẢNH]',
      contextText,
      pluginContext ? `\n[PLUGIN DATA]\n${pluginContext}` : '',
      recentHistory ? `\n[LỊCH SỬ GẦN ĐÂY]\n${recentHistory}` : '',
      `\n[CÂU HỎI HIỆN TẠI]\n${query}`
    ].filter(Boolean).join('\n');
  }

  /**
   * Smart offline synthesis when no LLM API key is configured.
   */
  synthesizeOffline(query, chunks, pluginResult = null) {
    if (pluginResult?.reply) {
      return pluginResult.reply;
    }

    if (!chunks || chunks.length === 0) {
      return [
        'Xin lỗi, tôi chưa tìm thấy thông tin khớp với câu hỏi của bạn trong cơ sở tri thức.',
        '',
        'Bạn có thể thử hỏi về:',
        '- **Giới thiệu**: Võ Duy Bình là ai? Học trường nào?',
        '- **Kỹ năng**: Frontend, Backend, AI/ML, Cloud & DevOps',
        '- **Dự án**: AI Content Generator Pro, Social Growth Suite, E-commerce Analytics Pro',
        '- **Chứng chỉ & Liên hệ**: AWS, GCP, IELTS, GitHub, Email',
        '- Hoặc gõ `/help` để xem các lệnh & plugin hỗ trợ.'
      ].join('\n');
    }

    return chunks
      .map(c => `### 📌 ${c.sectionPath || c.title}\n${c.raw || c.text}`)
      .join('\n\n---\n\n');
  }

  async generate(query, chunks, history = [], pluginResult = null) {
    if (pluginResult?.overrideReply) {
      return { reply: pluginResult.reply, mode: 'plugin' };
    }

    if (!this.isConfigured()) {
      return {
        reply: this.synthesizeOffline(query, chunks, pluginResult),
        mode: 'offline-rag'
      };
    }

    const userPrompt = this.buildPrompt(query, chunks, history, pluginResult?.context || '');

    try {
      if (this.provider === 'gemini') {
        const model = this.model || 'gemini-3.5-flash-lite';
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${this.apiKey}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: { temperature: 0.4, maxOutputTokens: 1024 }
          })
        });
        if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
        const data = await res.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return { reply: text, mode: `llm:${this.provider}` };
      } else if (this.provider === 'openai' || this.provider === 'groq') {
        const baseUrl = this.provider === 'groq'
          ? 'https://api.groq.com/openai/v1/chat/completions'
          : 'https://api.openai.com/v1/chat/completions';
        const model = this.model || (this.provider === 'groq' ? 'llama-3.3-70b-versatile' : 'gpt-4o-mini');
        const res = await fetch(baseUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.apiKey}`
          },
          body: JSON.stringify({
            model,
            temperature: 0.4,
            messages: [
              { role: 'system', content: SYSTEM_PROMPT },
              { role: 'user', content: userPrompt }
            ]
          })
        });
        if (!res.ok) throw new Error(`${this.provider} HTTP ${res.status}`);
        const data = await res.json();
        const text = data.choices?.[0]?.message?.content;
        if (text) return { reply: text, mode: `llm:${this.provider}` };
      } else if (this.provider === 'ollama') {
        const model = this.model || 'llama3.2';
        const res = await fetch(`${this.ollamaUrl}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            stream: false,
            messages: [
              { role: 'system', content: SYSTEM_PROMPT },
              { role: 'user', content: userPrompt }
            ]
          })
        });
        if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
        const data = await res.json();
        if (data.message?.content) return { reply: data.message.content, mode: 'llm:ollama' };
      }
    } catch (err) {
      // Graceful fallback to offline RAG if LLM call fails
      return {
        reply: this.synthesizeOffline(query, chunks, pluginResult),
        mode: 'offline-rag-fallback',
        llmError: err.message
      };
    }

    return {
      reply: this.synthesizeOffline(query, chunks, pluginResult),
      mode: 'offline-rag'
    };
  }
}
