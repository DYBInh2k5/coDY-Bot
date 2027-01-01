// ===== STATE =====
const STORAGE_KEY = 'cody_sessions_v3';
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
  'Kinh nghiệm tại Reputyze Asia?', 'Dự án HTQLLH', 'Vittel AI RACE 2026',
  'Kỹ năng PM & BA?', 'Liên hệ qua đâu?', '/cv', '/projects', '/graph', '/music'
];

const BUILTIN_PLUGINS_FALLBACK = [
  { name: 'resume-export', version: '2.0.0', description: 'Tạo tóm tắt CV chuẩn ATS / Portfolio (/cv)', trigger: '/cv' },
  { name: 'project-explorer', version: '2.0.0', description: 'Lọc dự án nổi bật theo tech stack (/projects)', trigger: '/projects' },
  { name: 'knowledge-graph', version: '1.0.0', description: 'Mạng lưới liên kết Kỹ năng ↔ Dự án (/graph)', trigger: '/graph' },
  { name: 'music-showcase', version: '1.0.0', description: 'Hồ sơ sản xuất âm nhạc & YouTube (/music)', trigger: '/music' },
  { name: 'datetime-calc', version: '1.0.0', description: 'Tính tuổi, ngày giờ & máy tính (= 2 + 2)', trigger: 'Võ Duy Bình bao nhiêu tuổi?' },
  { name: 'github-live', version: '1.0.0', description: 'Lấy thống kê GitHub trực tiếp của DYBInh2k5', trigger: 'github' },
  { name: 'profile-card', version: '2.0.0', description: 'Thẻ liên hệ & social links đầy đủ', trigger: 'lien he' },
  { name: 'slash-commands', version: '2.0.0', description: 'Lệnh hệ thống (/help, /stats, /plugins)', trigger: '/help' }
];

const COMMANDS = [
  { label: 'Xem CV Tóm tắt (/cv)', hint: 'Plugin', action: () => runQuickCommand('/cv') },
  { label: 'Khám phá Dự án (/projects)', hint: 'Plugin', action: () => runQuickCommand('/projects') },
  { label: 'Knowledge Graph (/graph)', hint: 'Plugin', action: () => runQuickCommand('/graph') },
  { label: 'Hồ sơ Âm nhạc (/music)', hint: 'Plugin', action: () => runQuickCommand('/music') },
  { label: 'Thẻ Liên hệ (/contact)', hint: 'Plugin', action: () => runQuickCommand('/contact') },
  { label: 'Chuyển sang tab Hồ sơ & Dự án', hint: 'View', action: () => switchView('profile') },
  { label: 'Chuyển sang tab Plugins', hint: 'View', action: () => switchView('plugins') },
  { label: 'Tạo cuộc trò chuyện mới', hint: 'Action', action: () => newSession() },
  { label: 'Đổi Dark / Light Mode', hint: 'UI', action: () => toggleTheme() },
  { label: 'Mở Cài đặt AI & Embeddings', hint: 'Modal', action: () => openModal('settings-modal') },
  { label: 'Mở Quản lý Tri thức', hint: 'Modal', action: () => openModal('knowledge-modal') }
];

// ===== OFFLINE BM25 ENGINE =====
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
        reply: '### Lệnh hỗ trợ\n- `/cv` — Tóm tắt CV\n- `/projects` — Dự án nổi bật\n- `/graph` — Knowledge Graph\n- `/stats` — Thống kê tri thức',
        sources: [], confidence: 100, mode: 'offline-static'
      };
    }
    if (q === '/stats') {
      const { chunks, df } = ensureIndex();
      return {
        reply: `### Thống kê tri thức\n- **Chunks:** ${chunks.length}\n- **Từ vựng:** ${df.size} terms`,
        sources: [], confidence: 100, mode: 'offline-static'
      };
    }
    const mapQuery = q === '/cv' ? 'Tóm tắt chuyên môn học vấn kinh nghiệm Reputyze'
      : q === '/projects' ? 'Dự án nổi bật HTQLLH DocuMind ShopGenius Vittel AI RACE'
      : q === '/graph' ? 'Kỹ năng kỹ thuật PM Full-Stack AI'
      : q === '/music' ? 'YouTube duybinh4741 âm nhạc'
      : query;

    const results = search(mapQuery, 3);
    if (!results.length) {
      return {
        reply: 'Chưa tìm thấy thông tin phù hợp. Hãy thử hỏi về **kinh nghiệm Reputyze Asia**, **dự án HTQLLH**, **DocuMind AI**, **Vittel AI RACE 2026** hoặc **liên hệ**.',
        sources: [], confidence: 0, mode: 'offline-static'
      };
    }
    return {
      reply: results.map(r => `### ${r.sectionPath || r.title}\n${r.raw || r.text}`).join('\n\n---\n\n'),
      sources: [...new Set(results.map(r => r.title).filter(Boolean))],
      confidence: results[0].confidence,
      mode: 'offline-static'
    };
  }
  return { answer, stats: () => ensureIndex() };
})();

// ===== VIEWS =====
function switchView(viewName) {
  document.querySelectorAll('.view-pane').forEach(p => p.classList.remove('active'));
  document.getElementById(`view-${viewName}`)?.classList.add('active');
  document.querySelectorAll('[data-view]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });
  if (viewName === 'plugins') renderPluginsView();
}

function renderPluginsView(plugins = BUILTIN_PLUGINS_FALLBACK) {
  const grid = document.getElementById('plugins-view-grid');
  if (!grid) return;
  grid.innerHTML = '';
  plugins.forEach(p => {
    const trigger = p.trigger || (p.triggers && p.triggers[0]) || '/help';
    const card = document.createElement('button');
    card.className = 'plugin-card';
    card.onclick = () => runQuickCommand(trigger);
    card.innerHTML = `
      <div class="card-top"><strong>${escapeHtml(p.name)}</strong><span>v${escapeHtml(p.version || '1.0.0')}</span></div>
      <p>${escapeHtml(p.description || '')}</p>
      <span class="proj-link">Thử ngay: <code>${escapeHtml(trigger)}</code> →</span>`;
    grid.appendChild(card);
  });
}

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
  switchView('chat');
}
function switchSession(id) {
  activeSessionId = id;
  renderSessions();
  renderMessages();
  switchView('chat');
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
  showToast('Đã xóa cuộc trò chuyện');
}
function renderSessions() {
  const list = document.getElementById('session-list');
  list.innerHTML = '';
  sessions.forEach(s => {
    const el = document.createElement('div');
    el.className = 'session-item' + (s.id === activeSessionId ? ' active' : '');
    el.onclick = () => switchSession(s.id);
    el.innerHTML = `<span class="session-title">${escapeHtml(s.title)}</span>
      <button class="session-del" title="Xóa" onclick="deleteSession(event, '${s.id}')">✕</button>`;
    list.appendChild(el);
  });
}

// ===== SAFE MARKDOWN =====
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

// ===== MESSAGES =====
function renderMessages() {
  const box = document.getElementById('messages');
  const s = getActiveSession();
  if (!s.messages.length) {
    box.innerHTML = `
      <div class="welcome-shell">
        <div class="welcome-head">
          <img src="/static/avatar.png" alt="Võ Duy Bình" class="welcome-avatar" onerror="this.style.display='none'">
          <div>
            <h2>Trợ lý AI của Võ Duy Bình</h2>
            <p>Tra cứu nhanh kinh nghiệm PM/BA/PO tại Reputyze Asia, dự án Full-Stack/AI, kỹ năng và thông tin liên hệ.</p>
          </div>
        </div>
        <div class="starter-grid">
          <button class="starter-card" onclick="quickAsk('Kinh nghiệm làm việc của Võ Duy Bình?')">
            <strong>Kinh nghiệm thực chiến</strong>
            <span>Reputyze Asia (Menas Group), ViewfinderMedia, FBNC, Inkdev, Microsoft for Startups.</span>
          </button>
          <button class="starter-card" onclick="quickAsk('/projects')">
            <strong>Dự án &amp; Cuộc thi AI</strong>
            <span>HTQLLH, DocuMind AI, ShopGenius AI, Flutter Task Planner, Vittel AI RACE 2026.</span>
          </button>
          <button class="starter-card" onclick="quickAsk('/cv')">
            <strong>Tóm tắt CV &amp; Chứng chỉ</strong>
            <span>ĐH Hoa Sen (GPA 3.2/4.0), IELTS 6.0, MOS &amp; định hướng nghề nghiệp.</span>
          </button>
          <button class="starter-card" onclick="quickAsk('Liên hệ qua đâu?')">
            <strong>Thông tin liên hệ</strong>
            <span>Email, SĐT/Zalo, Portfolio voduybinh272005.me &amp; CV Hub.</span>
          </button>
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
  const welcome = box.querySelector('.welcome-shell');
  if (welcome) welcome.remove();

  const row = document.createElement('div');
  row.className = `msg-row ${m.role}`;
  if (m.role === 'user') {
    row.innerHTML = `
      <div class="msg-av">B</div>
      <div class="msg-body">
        <div class="bubble">${escapeHtml(m.content)}</div>
        <div class="msg-meta"><span>${m.time}</span></div>
      </div>`;
  } else {
    const pct = Math.min(m.confidence || 0, 100);
    const sourcesHtml = m.sources?.length
      ? `<div class="sources">Nguồn: ${m.sources.map(s => `<span class="source-tag">${escapeHtml(s)}</span>`).join('')}</div>`
      : '';
    row.innerHTML = `
      <div class="msg-av"><img src="/static/avatar.png" alt="coDY" onerror="this.outerHTML='AI'"></div>
      <div class="msg-body">
        <div class="bubble">
          <div class="answer-slot">${renderMarkdown(m.content)}</div>
          ${sourcesHtml}
        </div>
        <div class="confidence-bar"><div class="confidence-fill" style="width:${pct}%"></div></div>
        <div class="msg-meta">
          <span>${m.time}</span>
          <span>Độ khớp ${pct}%</span>
          ${m.mode ? `<span>· ${escapeHtml(m.mode)}</span>` : ''}
          <div class="msg-actions">
            <button class="msg-act-btn" onclick="speakText(this)">Đọc</button>
            <button class="msg-act-btn" onclick="copyMsg(this)">Copy</button>
            <button class="msg-act-btn" onclick="sendFeedback('up', this)">👍</button>
            <button class="msg-act-btn" onclick="sendFeedback('down', this)">👎</button>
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

  switchView('chat');
  input.value = '';
  input.style.height = 'auto';
  isLoading = true;
  document.getElementById('send-btn').disabled = true;

  const session = getActiveSession();
  if (session.messages.length === 0) {
    session.title = text.slice(0, 34);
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

function runQuickCommand(cmd) {
  switchView('chat');
  quickAsk(cmd);
}

// ===== COMMAND PALETTE =====
function openCommandPalette() {
  document.getElementById('cmd-modal').classList.add('open');
  const inp = document.getElementById('cmd-search');
  inp.value = '';
  filterCommands('');
  setTimeout(() => inp.focus(), 40);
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
  showToast('Đã copy nội dung');
}
function sendFeedback(vote, btn) {
  if (backendOnline) {
    fetch('/api/feedback', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vote })
    }).catch(() => {});
  }
  btn.textContent = vote === 'up' ? '✓' : '✓';
  showToast('Cảm ơn phản hồi của bạn');
}

// ===== SETTINGS & KNOWLEDGE =====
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
  showToast('Đã lưu cài đặt AI');
}
async function triggerEmbed() {
  if (!backendOnline) return showToast('Cần chạy backend server');
  const llmConfig = getSavedSettings();
  showToast('Đang tạo Gemini Embeddings...');
  const res = await fetch('/api/knowledge/embed', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ llmConfig: llmConfig.provider ? llmConfig : null })
  }).then(r => r.json()).catch(() => ({ ok: false, error: 'Lỗi kết nối' }));
  if (res.ok) showToast(`Đã tạo ${res.count} Gemini vector embeddings!`);
  else showToast(res.error || 'Lỗi tạo embeddings');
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
    showToast(`Đã lưu ${data.file} (${data.stats.chunks} chunks)`);
    closeModal('knowledge-modal');
    updateStats();
  } else showToast(data.error || 'Lỗi');
}
async function reindexKnowledge() {
  if (!backendOnline) return showToast('Cần chạy backend server');
  const data = await fetch('/api/knowledge/reindex', { method: 'POST' }).then(r => r.json());
  if (data.ok) { showToast(`Đã re-index ${data.stats.chunks} chunks`); updateStats(); }
}
function openModal(id) {
  document.getElementById(id).classList.add('open');
  if (id === 'settings-modal') {
    const cfg = getSavedSettings();
    document.getElementById('llm-provider').value = cfg.provider || '';
    document.getElementById('llm-key').value = cfg.apiKey || '';
    document.getElementById('llm-model').value = cfg.model || '';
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
  setTimeout(() => t.classList.remove('show'), 2500);
}
function exportChat(ext = 'md') {
  const s = getActiveSession();
  if (!s.messages.length) return showToast('Chưa có tin nhắn nào!');
  let out = `# Chat với coDY — ${s.title}\n\n`;
  s.messages.forEach(m => { out += `### [${m.time}] ${m.role === 'user' ? 'Bạn' : 'coDY AI'}\n${m.content}\n\n`; });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([out], { type: 'text/markdown;charset=utf-8' }));
  a.download = `cody-chat-${Date.now()}.${ext}`;
  a.click();
  showToast('Đã xuất cuộc trò chuyện');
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
    if (data.plugins) renderPluginsView(data.plugins);
  } catch {
    backendOnline = false;
    const { chunks, df } = OfflineEngine.stats();
    document.getElementById('stat-chunks').textContent = chunks.length;
    document.getElementById('stat-vocab').textContent = df.size;
    document.getElementById('mode-badge').textContent = 'Offline Static';
    renderPluginsView(BUILTIN_PLUGINS_FALLBACK);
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
  renderPluginsView();
  updateStats();
  if (window.innerWidth < 780) {
    sidebarOpen = false;
    document.getElementById('sidebar').classList.add('collapsed');
  }
  document.getElementById('user-input').focus();
});
