// ===== STATE =====
const STORAGE_KEY = 'cody_sessions_v2';
const SETTINGS_KEY = 'cody_settings_v2';

let isDark = true;
let sidebarOpen = true;
let isLoading = false;
let recognition = null;
let isRecording = false;
let backendOnline = false;

let sessions = loadSessions();
let activeSessionId = sessions[0]?.id || createSessionObj().id;
if (!sessions.length) {
  sessions.push(createSessionObj(activeSessionId));
  saveSessions();
}

const CHIPS = [
  'Võ Duy Bình là ai?', 'Kỹ năng lập trình?', 'Dự án nổi bật?',
  'Chứng chỉ & bằng cấp?', 'Liên hệ qua đâu?', '/cv', '/projects', '/graph', '/music', '/help'
];

const COMMANDS = [
  { label: '📄 Xem CV Tóm tắt (/cv)', hint: 'Plugin', action: () => quickAsk('/cv') },
  { label: '🚀 Khám phá Dự án (/projects)', hint: 'Plugin', action: () => quickAsk('/projects') },
  { label: '🕸️ Knowledge Graph (/graph)', hint: 'Plugin', action: () => quickAsk('/graph') },
  { label: '🎵 Hồ sơ Âm nhạc (/music)', hint: 'Plugin', action: () => quickAsk('/music') },
  { label: '📬 Thẻ Liên hệ (/contact)', hint: 'Plugin', action: () => quickAsk('/contact') },
  { label: '📊 Thống kê Hệ thống (/stats)', hint: 'System', action: () => quickAsk('/stats') },
  { label: '🧩 Danh sách Plugins (/plugins)', hint: 'System', action: () => quickAsk('/plugins') },
  { label: '＋ Tạo cuộc trò chuyện mới', hint: 'Action', action: () => newSession() },
  { label: '🌗 Đổi Dark / Light Mode', hint: 'UI', action: () => toggleTheme() },
  { label: '⚙️ Mở Cài đặt AI & Embeddings', hint: 'Modal', action: () => openModal('settings-modal') },
  { label: '📚 Mở Quản lý Tri thức', hint: 'Modal', action: () => openModal('knowledge-modal') }
];

// ===== OFFLINE BM25 FALLBACK ENGINE =====
const OfflineEngine = (() => {
  function removeAccents(str = '') {
    return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
  }
  function tokenize(str = '') {
    return removeAccents(str).toLowerCase().match(/[@a-z0-9][a-z0-9.+_-]*/g) || [];
  }
  let index = null;
  function ensureIndex() {
    if (index) return index;
    const chunks = window.CODY_KNOWLEDGE?.chunks || [];
    const df = new Map();
    const docs = chunks.map(c => {
      const tokens = tokenize(`${c.title} ${c.sectionPath || ''} ${c.text}`);
      const tf = new Map();
      tokens.forEach(t => tf.set(t, (tf.get(t) || 0) + 1));
      tf.forEach((_, t) => df.set(t, (df.get(t) || 0) + 1));
      return { tf, len: tokens.length || 1 };
    });
    const avgLen = docs.reduce((s, d) => s + d.len, 0) / (docs.length || 1);
    index = { chunks, docs, df, avgLen };
    return index;
  }
  function search(query, topK = 3) {
    const { chunks, docs, df, avgLen } = ensureIndex();
    const qTokens = tokenize(query);
    if (!qTokens.length || !chunks.length) return [];
    const N = chunks.length, k1 = 1.5, b = 0.75;
    const scored = [];
    let maxScore = 0;
    for (let i = 0; i < chunks.length; i++) {
      let score = 0;
      const { tf, len } = docs[i];
      for (const term of qTokens) {
        const f = tf.get(term) || 0;
        if (!f) continue;
        const n = df.get(term) || 0;
        const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
        score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + b * (len / avgLen))));
      }
      if (score > 0.05) {
        if (score > maxScore) maxScore = score;
        scored.push({ i, score });
      }
    }
    scored.sort((a, b) => b.score - a.score);
    const denom = Math.max(maxScore, 8);
    return scored.slice(0, topK).map(s => ({
      ...chunks[s.i],
      confidence: Math.min(99, Math.max(15, Math.round((s.score / denom) * 95)))
    }));
  }
  function answer(query) {
    const q = query.trim().toLowerCase();
    if (q === '/help') {
      return {
        reply: '### ⚡ Chế độ Offline Static\n- Bạn đang chạy chế độ tĩnh (GitHub Pages / không backend).\n- Hỗ trợ tìm kiếm BM25 tiếng Việt có/không dấu.\n- Gõ `/stats` để xem thống kê tri thức.',
        sources: [], confidence: 100, mode: 'offline-static'
      };
    }
    if (q === '/stats') {
      const { chunks, df } = ensureIndex();
      return {
        reply: `### 📊 Thống kê Offline\n- **Chunks:** ${chunks.length}\n- **Từ vựng:** ${df.size} terms`,
        sources: [], confidence: 100, mode: 'offline-static'
      };
    }
    const results = search(query, 3);
    if (!results.length) {
      return {
        reply: 'Xin lỗi, tôi chưa tìm thấy thông tin phù hợp. Hãy thử hỏi về **kỹ năng**, **dự án**, **chứng chỉ**, **liên hệ** hoặc **âm nhạc** của Võ Duy Bình.',
        sources: [], confidence: 0, mode: 'offline-static'
      };
    }
    return {
      reply: results.map(r => `### 📌 ${r.sectionPath || r.title}\n${r.raw || r.text}`).join('\n\n---\n\n'),
      sources: [...new Set(results.map(r => r.title).filter(Boolean))],
      confidence: results[0].confidence,
      mode: 'offline-static'
    };
  }
  return { answer, stats: () => ensureIndex() };
})();

// ===== SESSIONS =====
function createSessionObj(id = 's_' + Date.now()) {
  return { id, title: 'Cuộc trò chuyện mới', messages: [], createdAt: Date.now() };
}
function loadSessions() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); } catch { return []; }
}
function saveSessions() { localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions.slice(0, 30))); }
function getActiveSession() { return sessions.find(s => s.id === activeSessionId) || sessions[0]; }
function newSession() {
  const s = createSessionObj();
  sessions.unshift(s);
  activeSessionId = s.id;
  saveSessions();
  renderSessions();
  renderMessages();
}
function switchSession(id) {
  activeSessionId = id;
  renderSessions();
  renderMessages();
}
function deleteSession(e, id) {
  e.stopPropagation();
  sessions = sessions.filter(s => s.id !== id);
  if (!sessions.length) sessions.push(createSessionObj());
  if (activeSessionId === id) activeSessionId = sessions[0].id;
  saveSessions();
  renderSessions();
  renderMessages();
}
function clearCurrentSession() {
  if (!confirm('Xóa toàn bộ tin nhắn trong cuộc trò chuyện này?')) return;
  const s = getActiveSession();
  s.messages = [];
  s.title = 'Cuộc trò chuyện mới';
  saveSessions();
  if (backendOnline) {
    fetch('/api/clear', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: s.id })
    }).catch(() => {});
  }
  renderSessions();
  renderMessages();
  showToast('🗑️ Đã xóa cuộc trò chuyện');
}
function renderSessions() {
  const list = document.getElementById('session-list');
  list.innerHTML = '';
  sessions.forEach(s => {
    const el = document.createElement('div');
    el.className = 'session-item' + (s.id === activeSessionId ? ' active' : '');
    el.onclick = () => switchSession(s.id);
    el.innerHTML = `<span class="session-title">💬 ${escapeHtml(s.title)}</span>
      <button class="session-del" title="Xóa" onclick="deleteSession(event, '${s.id}')">✕</button>`;
    list.appendChild(el);
  });
}

// ===== SAFE MARKDOWN RENDERER =====
function escapeHtml(str = '') {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function renderMarkdown(md = '') {
  let text = escapeHtml(md);
  text = text.replace(/```([\s\S]*?)```/g, (_, code) => `<pre><code>${code.trim()}</code></pre>`);
  text = text.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  text = text.replace(/^### (.+)$/gm, '<h3>$1</h3>');
  text = text.replace(/^#### (.+)$/gm, '<h4>$1</h4>');
  text = text.replace(/^---$/gm, '<hr>');
  text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/\*(.+?)\*/g, '<em>$1</em>');
  text = text.replace(/(?:^- .+(?:\n|$))+/gm, block => {
    const items = block.trim().split('\n').map(l => `<li>${l.replace(/^- /, '')}</li>`).join('');
    return `<ul>${items}</ul>`;
  });
  text = text.replace(/\n{2,}/g, '<br><br>').replace(/\n/g, '<br>');
  return `<div class="md-content">${text}</div>`;
}

// ===== RENDER MESSAGES & HERO BENTO =====
function renderMessages() {
  const box = document.getElementById('messages');
  const s = getActiveSession();
  if (!s.messages.length) {
    box.innerHTML = `
      <div class="hero-welcome">
        <div class="hero-card">
          <img src="/static/avatar.png" alt="coDY" class="hero-avatar" onerror="this.style.display='none'">
          <h2>Xin chào! Tôi là coDY AI Studio</h2>
          <p>Trợ lý tri thức thông minh của <strong>Võ Duy Bình</strong> — hỗ trợ Hybrid BM25 + Gemini Embeddings, Plugins, Streaming &amp; Voice.</p>
        </div>
        <div class="bento-grid">
          <div class="bento-card" onclick="quickAsk('Kỹ năng lập trình của Bình?')">
            <span class="b-icon">💻</span>
            <h4>Tech Stack &amp; AI/ML</h4>
            <p>Full Stack Web, Python, TypeScript, Cloud, PyTorch &amp; LLM.</p>
          </div>
          <div class="bento-card" onclick="quickAsk('/projects')">
            <span class="b-icon">🚀</span>
            <h4>Dự án nổi bật</h4>
            <p>AI Content Generator Pro, Social Growth Suite, Analytics Pro...</p>
          </div>
          <div class="bento-card" onclick="quickAsk('/graph')">
            <span class="b-icon">🕸️</span>
            <h4>Knowledge Graph</h4>
            <p>Khám phá liên kết Kỹ năng ↔ Dự án ↔ Chứng chỉ.</p>
          </div>
          <div class="bento-card" onclick="quickAsk('/cv')">
            <span class="b-icon">📄</span>
            <h4>CV &amp; Chứng chỉ</h4>
            <p>AWS, GCP, Azure, IELTS 6.0, MOS Expert &amp; thông tin liên hệ.</p>
          </div>
        </div>
      </div>`;
    return;
  }
  box.innerHTML = '';
  s.messages.forEach(m => appendMessageDOM(m));
  scrollToBottom();
}

function appendMessageDOM(m) {
  const box = document.getElementById('messages');
  const welcome = box.querySelector('.hero-welcome');
  if (welcome) welcome.remove();

  const row = document.createElement('div');
  row.className = `msg-row ${m.role}`;
  if (m.role === 'user') {
    row.innerHTML = `
      <div class="msg-av">🙋</div>
      <div class="msg-body">
        <div class="bubble">${escapeHtml(m.content)}</div>
        <div class="msg-meta"><span>${m.time}</span></div>
      </div>`;
  } else {
    const pct = Math.min(m.confidence || 0, 100);
    const sourcesHtml = m.sources?.length
      ? `<div class="sources">🔍 ${m.sources.map(s => `<span class="source-tag">${escapeHtml(s)}</span>`).join('')}</div>`
      : '';
    row.innerHTML = `
      <div class="msg-av"><img src="/static/avatar.png" alt="coDY" onerror="this.outerHTML='🤖'"></div>
      <div class="msg-body">
        <div class="bubble">
          <div class="answer-slot">${renderMarkdown(m.content)}</div>
          ${sourcesHtml}
        </div>
        <div class="confidence-bar"><div class="confidence-fill" style="width:${pct}%"></div></div>
        <div class="msg-meta">
          <span>${m.time}</span>
          <span>Độ khớp: ${pct}%</span>
          ${m.mode ? `<span>· ${escapeHtml(m.mode)}</span>` : ''}
          <div class="msg-actions">
            <button class="msg-act-btn" title="Đọc" onclick="speakText(this)">🔊</button>
            <button class="msg-act-btn" title="Copy" onclick="copyMsg(this)">📋</button>
            <button class="msg-act-btn" title="Hữu ích" onclick="sendFeedback('up', this)">👍</button>
            <button class="msg-act-btn" title="Chưa ổn" onclick="sendFeedback('down', this)">👎</button>
          </div>
        </div>
      </div>`;
    row.dataset.rawText = m.content;
  }
  box.appendChild(row);
  return row;
}

// ===== SEND & STREAM =====
async function sendMsg() {
  if (isLoading) return;
  const input = document.getElementById('user-input');
  const text = input.value.trim();
  if (!text) return;

  input.value = '';
  input.style.height = 'auto';
  isLoading = true;
  document.getElementById('send-btn').disabled = true;

  const session = getActiveSession();
  if (session.messages.length === 0) {
    session.title = text.slice(0, 36);
    renderSessions();
  }

  const userMsg = { role: 'user', content: text, time: getTime() };
  session.messages.push(userMsg);
  appendMessageDOM(userMsg);
  saveSessions();
  scrollToBottom();

  const botMsg = { role: 'bot', content: '...', time: getTime(), sources: [], confidence: 0, mode: '' };
  const botRow = appendMessageDOM(botMsg);
  const slot = botRow.querySelector('.answer-slot');

  try {
    if (backendOnline) {
      const llmConfig = getSavedSettings();
      const res = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          sessionId: session.id,
          llmConfig: llmConfig.provider ? llmConfig : null
        })
      });

      if (!res.ok || !res.body) throw new Error('Stream unavailable');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulated = '';
      let meta = {};

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const ev of events) {
          const lines = ev.split('\n');
          const eventName = (lines.find(l => l.startsWith('event:')) || '').slice(6).trim();
          const dataStr = (lines.find(l => l.startsWith('data:')) || '').slice(5).trim();
          if (!dataStr) continue;
          const payload = JSON.parse(dataStr);

          if (eventName === 'token') {
            accumulated += payload.token;
            slot.innerHTML = renderMarkdown(accumulated);
            scrollToBottom();
          } else if (eventName === 'done') {
            meta = payload;
          }
        }
      }

      botMsg.content = accumulated || 'Không có phản hồi.';
      botMsg.sources = meta.sources || [];
      botMsg.confidence = meta.confidence ?? 0;
      botMsg.mode = meta.mode || 'hybrid-rag';
    } else {
      const offline = OfflineEngine.answer(text);
      botMsg.content = offline.reply;
      botMsg.sources = offline.sources;
      botMsg.confidence = offline.confidence;
      botMsg.mode = offline.mode;
    }

    botRow.remove();
    session.messages.push(botMsg);
    appendMessageDOM(botMsg);
    saveSessions();
    scrollToBottom();
    updateStats();
  } catch {
    const offline = OfflineEngine.answer(text);
    botMsg.content = offline.reply;
    botMsg.sources = offline.sources;
    botMsg.confidence = offline.confidence;
    botMsg.mode = 'offline-fallback';
    botRow.remove();
    session.messages.push(botMsg);
    appendMessageDOM(botMsg);
    saveSessions();
  } finally {
    isLoading = false;
    document.getElementById('send-btn').disabled = false;
    input.focus();
  }
}

function quickAsk(text) {
  document.getElementById('user-input').value = text;
  sendMsg();
}

// ===== COMMAND PALETTE =====
function openCommandPalette() {
  document.getElementById('cmd-modal').classList.add('open');
  const inp = document.getElementById('cmd-search');
  inp.value = '';
  filterCommands('');
  setTimeout(() => inp.focus(), 50);
}
function filterCommands(q) {
  const list = document.getElementById('cmd-list');
  const norm = q.trim().toLowerCase();
  const items = COMMANDS.filter(c => !norm || c.label.toLowerCase().includes(norm) || c.hint.toLowerCase().includes(norm));
  list.innerHTML = '';
  items.forEach(c => {
    const el = document.createElement('div');
    el.className = 'cmd-item';
    el.innerHTML = `<strong>${escapeHtml(c.label)}</strong><span>${escapeHtml(c.hint)}</span>`;
    el.onclick = () => { closeModal('cmd-modal'); c.action(); };
    list.appendChild(el);
  });
}

// ===== VOICE & ACTIONS =====
function toggleVoiceInput() {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) return showToast('Trình duyệt chưa hỗ trợ SpeechRecognition');
  const btn = document.getElementById('voice-btn');
  if (isRecording && recognition) { recognition.stop(); return; }
  recognition = new SpeechRec();
  recognition.lang = 'vi-VN';
  recognition.onstart = () => { isRecording = true; btn.classList.add('recording'); };
  recognition.onend = () => { isRecording = false; btn.classList.remove('recording'); };
  recognition.onresult = e => {
    const input = document.getElementById('user-input');
    input.value = (input.value ? input.value + ' ' : '') + e.results[0][0].transcript;
    autoResize(input);
  };
  recognition.start();
}
function speakText(btn) {
  if (!window.speechSynthesis) return showToast('Không hỗ trợ đọc giọng nói');
  window.speechSynthesis.cancel();
  const text = (btn.closest('.msg-row')?.dataset.rawText || '').replace(/[#*`[\]()]/g, '');
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'vi-VN';
  window.speechSynthesis.speak(utter);
}
function copyMsg(btn) {
  navigator.clipboard.writeText(btn.closest('.msg-row')?.dataset.rawText || '');
  showToast('📋 Đã copy nội dung');
}
function sendFeedback(vote, btn) {
  if (backendOnline) {
    fetch('/api/feedback', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vote })
    }).catch(() => {});
  }
  btn.textContent = vote === 'up' ? '✅' : '📝';
  showToast(vote === 'up' ? 'Cảm ơn đánh giá tích cực!' : 'Đã ghi nhận góp ý!');
}

// ===== SETTINGS, EMBEDDINGS & KNOWLEDGE =====
function getSavedSettings() {
  try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'); } catch { return {}; }
}
function saveSettings() {
  const cfg = {
    provider: document.getElementById('llm-provider').value,
    apiKey: document.getElementById('llm-key').value.trim(),
    model: document.getElementById('llm-model').value.trim()
  };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(cfg));
  closeModal('settings-modal');
  showToast('💾 Đã lưu cài đặt AI');
}
async function triggerEmbed() {
  if (!backendOnline) return showToast('Cần chạy backend server');
  const llmConfig = getSavedSettings();
  showToast('⚡ Đang tạo Gemini Embeddings...');
  const res = await fetch('/api/knowledge/embed', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ llmConfig: llmConfig.provider ? llmConfig : null })
  }).then(r => r.json()).catch(() => ({ ok: false, error: 'Lỗi kết nối' }));
  if (res.ok) showToast(`✅ Đã tạo ${res.count} Gemini vector embeddings!`);
  else showToast('❌ ' + (res.error || 'Lỗi tạo embeddings'));
}
async function uploadKnowledge() {
  if (!backendOnline) return showToast('Cần chạy backend server để ghi file');
  const filename = document.getElementById('kb-filename').value.trim();
  const content = document.getElementById('kb-content').value.trim();
  if (!filename || !content) return showToast('Nhập tên file và nội dung');
  const data = await fetch('/api/knowledge', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename, content })
  }).then(r => r.json());
  if (data.ok) {
    showToast(`✅ Đã lưu ${data.file} (${data.stats.chunks} chunks)`);
    closeModal('knowledge-modal');
    updateStats();
  } else showToast('❌ ' + (data.error || 'Lỗi'));
}
async function reindexKnowledge() {
  if (!backendOnline) return showToast('Cần chạy backend server');
  const data = await fetch('/api/knowledge/reindex', { method: 'POST' }).then(r => r.json());
  if (data.ok) { showToast(`🔄 Đã re-index ${data.stats.chunks} chunks`); updateStats(); }
}
async function openModal(id) {
  document.getElementById(id).classList.add('open');
  if (id === 'settings-modal') {
    const cfg = getSavedSettings();
    document.getElementById('llm-provider').value = cfg.provider || '';
    document.getElementById('llm-key').value = cfg.apiKey || '';
    document.getElementById('llm-model').value = cfg.model || '';
    const box = document.getElementById('modal-plugin-list');
    if (backendOnline) {
      const res = await fetch('/api/plugins').then(r => r.json()).catch(() => null);
      if (res?.plugins) {
        box.innerHTML = res.plugins.map(p =>
          `<div class="plugin-item"><strong>${escapeHtml(p.name)}</strong> <code>v${p.version}</code><br><small>${escapeHtml(p.description)}</small></div>`
        ).join('');
      }
    } else {
      box.innerHTML = '<div class="plugin-item">Chế độ Offline Static — chạy <code>npm start</code> để dùng đầy đủ plugins.</div>';
    }
  }
}
function closeModal(id) { document.getElementById(id).classList.remove('open'); }
function closeModalOnBackdrop(e, id) { if (e.target.id === id) closeModal(id); }

// ===== UTILS =====
function getTime() { return new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }); }
function autoResize(el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 120) + 'px'; }
function handleKey(e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMsg(); } }
function scrollToBottom() { const b = document.getElementById('messages'); b.scrollTo({ top: b.scrollHeight, behavior: 'smooth' }); }
function toggleTheme() {
  isDark = !isDark;
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  document.getElementById('theme-btn').textContent = isDark ? '🌙' : '☀️';
}
function toggleSidebar() {
  sidebarOpen = !sidebarOpen;
  document.getElementById('sidebar').classList.toggle('collapsed', !sidebarOpen);
}
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2600);
}
function exportChat(ext = 'md') {
  const s = getActiveSession();
  if (!s.messages.length) return showToast('Chưa có tin nhắn nào!');
  let out = `# Chat với coDY AI Studio — ${s.title}\n\n`;
  s.messages.forEach(m => { out += `### [${m.time}] ${m.role === 'user' ? '🙋 Bạn' : '🤖 coDY AI'}\n${m.content}\n\n`; });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([out], { type: 'text/markdown;charset=utf-8' }));
  a.download = `cody-chat-${Date.now()}.${ext}`;
  a.click();
  showToast('📥 Đã xuất cuộc trò chuyện!');
}

async function updateStats() {
  try {
    const res = await fetch(`/api/stats?sessionId=${encodeURIComponent(activeSessionId)}`);
    if (!res.ok) throw new Error('offline');
    const data = await res.json();
    backendOnline = true;
    document.getElementById('stat-chunks').textContent = data.chunks;
    document.getElementById('stat-vocab').textContent = data.vocabSize >= 1000 ? (data.vocabSize / 1000).toFixed(1) + 'k' : data.vocabSize;
    document.getElementById('stat-plugins').textContent = data.plugins?.length ?? 8;
    document.getElementById('mode-badge').textContent = data.hasSemanticEmbeddings ? 'Gemini Hybrid' : (data.llmMode || 'Hybrid RAG');
  } catch {
    backendOnline = false;
    const { chunks, df } = OfflineEngine.stats();
    document.getElementById('stat-chunks').textContent = chunks.length;
    document.getElementById('stat-vocab').textContent = df.size;
    document.getElementById('mode-badge').textContent = 'Offline Static';
  }
}

document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openCommandPalette();
  } else if (e.key === 'Escape') {
    ['cmd-modal', 'settings-modal', 'knowledge-modal'].forEach(closeModal);
  }
});

document.addEventListener('DOMContentLoaded', () => {
  const bar = document.getElementById('chips-bar');
  CHIPS.forEach(c => {
    const el = document.createElement('div');
    el.className = 'chip';
    el.textContent = c;
    el.onclick = () => quickAsk(c);
    bar.appendChild(el);
  });
  renderSessions();
  renderMessages();
  updateStats();
  if (window.innerWidth < 760) {
    sidebarOpen = false;
    document.getElementById('sidebar').classList.add('collapsed');
  }
  document.getElementById('user-input').focus();
});
