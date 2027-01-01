// ===== STATE =====
const STORAGE_KEY = 'cody_sessions_v4';
const SETTINGS_KEY = 'cody_settings_v2';

let isDark = true;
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
  { label: '/cv', q: '/cv', color: 'hover:text-primary' },
  { label: '/jd (Chấm fit JD)', q: '/jd', color: 'hover:text-secondary' },
  { label: '/hire', q: '/hire', color: 'hover:text-secondary' },
  { label: '/projects', q: '/projects', color: 'hover:text-secondary' },
  { label: '/graph', q: '/graph', color: 'hover:text-primary' },
  { label: '/music', q: '/music', color: 'hover:text-tertiary' },
  { label: 'Reputyze Asia?', q: 'Kinh nghiệm tại Reputyze Asia?', color: 'hover:text-primary' },
  { label: 'Vittel AI RACE?', q: 'Vittel AI RACE 2026', color: 'hover:text-secondary' }
];

const BUILTIN_PLUGINS_FALLBACK = [
  { name: 'resume-export', version: '2.0.0', description: 'Tạo tóm tắt CV chuẩn ATS / Portfolio (/cv)', trigger: '/cv' },
  { name: 'jd-fit', version: '1.0.0', description: 'Đối chiếu JD và chấm điểm độ phù hợp (/jd)', trigger: '/jd' },
  { name: 'hire-lead', version: '1.0.0', description: 'Kết nối phỏng vấn & hợp tác (/hire)', trigger: '/hire' },
  { name: 'project-explorer', version: '2.0.0', description: 'Lọc dự án nổi bật theo tech stack (/projects)', trigger: '/projects' },
  { name: 'knowledge-graph', version: '1.0.0', description: 'Mạng lưới liên kết Kỹ năng ↔ Dự án (/graph)', trigger: '/graph' },
  { name: 'music-showcase', version: '1.0.0', description: 'Hồ sơ sản xuất âm nhạc & YouTube (/music)', trigger: '/music' },
  { name: 'datetime-calc', version: '1.0.0', description: 'Tính tuổi, ngày giờ & máy tính (= 2 + 2)', trigger: 'Võ Duy Bình bao nhiêu tuổi?' },
  { name: 'github-live', version: '1.0.0', description: 'Lấy thống kê GitHub trực tiếp của DYBInh2k5', trigger: 'github' },
  { name: 'profile-card', version: '2.0.0', description: 'Thẻ liên hệ & social links đầy đủ', trigger: 'lien he' },
  { name: 'slash-commands', version: '2.0.0', description: 'Lệnh hệ thống (/help, /stats, /plugins)', trigger: '/help' }
];

const COMMANDS = [
  { label: 'JD Fit Analyzer (/jd)', hint: 'Plugin', icon: 'fact_check', action: () => runQuickCommand('/jd') },
  { label: 'Book Interview / Hire (/hire)', hint: 'Modal', icon: 'handshake', action: () => openModal('hire-modal') },
  { label: 'View Executive CV', hint: '/cv', icon: 'description', action: () => runQuickCommand('/cv') },
  { label: 'Explore Key Projects', hint: '/projects', icon: 'deployed_code', action: () => runQuickCommand('/projects') },
  { label: 'Knowledge Graph Explorer', hint: '/graph', icon: 'hub', action: () => runQuickCommand('/graph') },
  { label: 'Music Production Profile', hint: '/music', icon: 'music_note', action: () => runQuickCommand('/music') },
  { label: 'Contact & Social Links', hint: '/contact', icon: 'alternate_email', action: () => runQuickCommand('/contact') },
  { label: 'Switch to Experience & Projects', hint: 'View', icon: 'work_history', action: () => switchView('profile') },
  { label: 'Switch to Plugins & Knowledge', hint: 'View', icon: 'extension', action: () => switchView('plugins') },
  { label: 'New Chat Session', hint: 'Action', icon: 'add', action: () => newSession() },
  { label: 'Toggle Dark / Light Theme', hint: 'UI', icon: 'dark_mode', action: () => toggleTheme() },
  { label: 'AI Settings & Gemini Embeddings', hint: 'Modal', icon: 'settings', action: () => openModal('settings-modal') },
  { label: 'Manage Knowledge Base (.md)', hint: 'Modal', icon: 'menu_book', action: () => openModal('knowledge-modal') }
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

// ===== NAVIGATION & SIDEBAR =====
function toggleSidebar() {
  const sidebar = document.getElementById('side-nav');
  const backdrop = document.getElementById('sidebar-backdrop');
  sidebar.classList.toggle('-translate-x-full');
  backdrop.classList.toggle('hidden');
}

function closeSidebarMobile() {
  if (window.innerWidth < 1024) {
    document.getElementById('side-nav').classList.add('-translate-x-full');
    document.getElementById('sidebar-backdrop').classList.add('hidden');
  }
}

function switchView(viewName) {
  document.querySelectorAll('.view-pane').forEach(p => {
    const active = p.id === `view-${viewName}`;
    p.classList.toggle('hidden', !active);
    p.classList.toggle('flex', active && viewName === 'chat');
  });

  document.querySelectorAll('.nav-tab').forEach(btn => {
    const active = btn.dataset.view === viewName;
    btn.classList.toggle('border-l-2', active);
    btn.classList.toggle('border-primary', active);
    btn.classList.toggle('text-primary', active);
    btn.classList.toggle('bg-surface-container/70', active);
    btn.classList.toggle('text-on-surface-variant', !active);
  });

  document.querySelectorAll('.top-tab').forEach(btn => {
    const active = btn.dataset.view === viewName;
    btn.classList.toggle('border-b-2', active);
    btn.classList.toggle('border-primary', active);
    btn.classList.toggle('text-primary', active);
    btn.classList.toggle('text-on-surface-variant', !active);
  });

  if (viewName === 'plugins') renderPluginsView();
  closeSidebarMobile();
}

function renderPluginsView(plugins = BUILTIN_PLUGINS_FALLBACK) {
  const grid = document.getElementById('plugins-view-grid');
  if (!grid) return;
  grid.innerHTML = '';
  plugins.forEach(p => {
    const trigger = p.trigger || (p.triggers && p.triggers[0]) || '/help';
    const card = document.createElement('button');
    card.className = 'text-left p-4 rounded-xl bg-surface-container-low hover:bg-surface-container border border-outline-variant/40 hover:border-primary/50 transition-all flex flex-col gap-1.5';
    card.onclick = () => runQuickCommand(trigger);
    card.innerHTML = `
      <div class="flex justify-between items-center w-full">
        <strong class="text-on-surface text-[14px]">${escapeHtml(p.name)}</strong>
        <span class="text-[11px] text-outline">v${escapeHtml(p.version || '1.0.0')}</span>
      </div>
      <p class="text-[12.5px] text-on-surface-variant leading-relaxed">${escapeHtml(p.description || '')}</p>
      <span class="text-[11.5px] text-secondary mt-1 font-mono">Thử ngay: ${escapeHtml(trigger)} →</span>`;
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
    const active = s.id === activeSessionId;
    const el = document.createElement('div');
    el.className = `group flex items-center justify-between gap-2 px-3 py-2 rounded-lg cursor-pointer transition-all ${active ? 'bg-surface-container text-on-surface font-medium' : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'}`;
    el.onclick = () => switchSession(s.id);
    el.innerHTML = `
      <div class="flex items-center gap-2 min-w-0 flex-1">
        <span class="material-symbols-outlined text-[15px] ${active ? 'text-primary' : 'text-outline'}">chat_bubble_outline</span>
        <span class="text-[12.5px] truncate">${escapeHtml(s.title)}</span>
      </div>
      <button class="opacity-0 group-hover:opacity-100 text-outline hover:text-red-400 text-[12px] px-1" title="Xóa" onclick="deleteSession(event, '${s.id}')">✕</button>`;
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

// ===== RENDER WELCOME HERO & MESSAGES =====
function renderMessages() {
  const box = document.getElementById('messages');
  const s = getActiveSession();
  if (!s.messages.length) {
    box.innerHTML = `
      <div class="welcome-hero flex-1 flex flex-col justify-center my-auto py-4">
        <div class="text-center mb-7">
          <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 mb-3">
            <span class="material-symbols-outlined text-[15px] text-primary">auto_awesome</span>
            <span class="text-[11px] font-semibold text-primary tracking-wide uppercase">Executive AI &amp; Portfolio Assistant</span>
          </div>
          <h1 class="font-display font-bold text-3xl md:text-[40px] md:leading-[48px] text-on-surface tracking-tight mb-2.5">
            Hello, I'm <span class="bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">coDY AI</span>
          </h1>
          <p class="text-[14px] md:text-[15px] text-on-surface-variant max-w-xl mx-auto leading-relaxed">
            Hỏi tôi bất cứ điều gì về <span class="text-on-surface font-medium">Võ Duy Bình</span> — IT Project Manager, BA/PO, Full-Stack &amp; Flutter Developer, và AI Automation Builder.
          </p>
          <p class="mt-1.5 text-[12px] text-outline">
            Hoa Sen University · GPA 3.2/4.0 · Reputyze Asia PM/BA/PO
          </p>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <button class="group text-left p-4 rounded-xl bg-surface-container-low/80 hover:bg-surface-container border border-outline-variant/40 hover:border-primary/40 transition-all active:scale-[0.99]" onclick="quickAsk('Kinh nghiệm làm việc tại Reputyze Asia và các công ty trước?')">
            <div class="flex items-center justify-between mb-2.5">
              <div class="w-9 h-9 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                <span class="material-symbols-outlined text-[20px]">business_center</span>
              </div>
              <span class="material-symbols-outlined text-[18px] text-outline group-hover:text-primary group-hover:translate-x-0.5 transition-all">arrow_forward</span>
            </div>
            <h3 class="font-display font-semibold text-[15px] text-on-surface mb-1">Work Experience</h3>
            <p class="text-[12.5px] text-on-surface-variant">Reputyze Asia (Menas Group), ViewfinderMedia, FBNC, Inkdev &amp; Microsoft for Startups.</p>
          </button>

          <button class="group text-left p-4 rounded-xl bg-surface-container-low/80 hover:bg-surface-container border border-outline-variant/40 hover:border-secondary/40 transition-all active:scale-[0.99]" onclick="quickAsk('/projects')">
            <div class="flex items-center justify-between mb-2.5">
              <div class="w-9 h-9 rounded-lg bg-secondary/10 border border-secondary/20 flex items-center justify-center text-secondary">
                <span class="material-symbols-outlined text-[20px]">deployed_code</span>
              </div>
              <span class="material-symbols-outlined text-[18px] text-outline group-hover:text-secondary group-hover:translate-x-0.5 transition-all">arrow_forward</span>
            </div>
            <h3 class="font-display font-semibold text-[15px] text-on-surface mb-1">Key Projects</h3>
            <p class="text-[12.5px] text-on-surface-variant">HTQLLH, DocuMind AI (RAG), ShopGenius AI, Vittel AI RACE 2026 &amp; Flutter apps.</p>
          </button>

          <button class="group text-left p-4 rounded-xl bg-surface-container-low/80 hover:bg-surface-container border border-outline-variant/40 hover:border-tertiary/40 transition-all active:scale-[0.99]" onclick="quickAsk('/cv')">
            <div class="flex items-center justify-between mb-2.5">
              <div class="w-9 h-9 rounded-lg bg-tertiary/10 border border-tertiary/20 flex items-center justify-center text-tertiary">
                <span class="material-symbols-outlined text-[20px]">workspace_premium</span>
              </div>
              <span class="material-symbols-outlined text-[18px] text-outline group-hover:text-tertiary group-hover:translate-x-0.5 transition-all">arrow_forward</span>
            </div>
            <h3 class="font-display font-semibold text-[15px] text-on-surface mb-1">CV &amp; Certifications</h3>
            <p class="text-[12.5px] text-on-surface-variant">ĐH Hoa Sen (GPA 3.2/4.0), IELTS 6.0, MOS Specialist &amp; tóm tắt hồ sơ.</p>
          </button>

          <button class="group text-left p-4 rounded-xl bg-surface-container-low/80 hover:bg-surface-container border border-outline-variant/40 hover:border-primary/40 transition-all active:scale-[0.99]" onclick="quickAsk('/contact')">
            <div class="flex items-center justify-between mb-2.5">
              <div class="w-9 h-9 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                <span class="material-symbols-outlined text-[20px]">alternate_email</span>
              </div>
              <span class="material-symbols-outlined text-[18px] text-outline group-hover:text-primary group-hover:translate-x-0.5 transition-all">arrow_forward</span>
            </div>
            <h3 class="font-display font-semibold text-[15px] text-on-surface mb-1">Contact &amp; Links</h3>
            <p class="text-[12.5px] text-on-surface-variant">Email, SĐT/Zalo, GitHub, LinkedIn, Portfolio &amp; CV Hub.</p>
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
  const welcome = box.querySelector('.welcome-hero');
  if (welcome) welcome.remove();

  const row = document.createElement('div');
  if (m.role === 'user') {
    row.className = 'flex justify-end';
    row.innerHTML = `
      <div class="max-w-[82%] flex flex-col items-end gap-1">
        <div class="px-4 py-2.5 rounded-2xl rounded-br-sm bg-gradient-to-r from-primary-container/90 to-secondary-container/90 text-white text-[14px] leading-relaxed shadow-md">${escapeHtml(m.content)}</div>
        <span class="text-[11px] text-outline px-1">${m.time}</span>
      </div>`;
  } else {
    const pct = Math.min(m.confidence || 0, 100);
    const sourcesHtml = m.sources?.length
      ? `<div class="mt-3 pt-2.5 border-t border-outline-variant/30 flex flex-wrap items-center gap-1.5 text-[11px] text-outline">
          <span>Nguồn:</span>
          ${m.sources.map(s => `<span class="px-2 py-0.5 rounded bg-surface-container border border-outline-variant/40 text-on-surface-variant">${escapeHtml(s)}</span>`).join('')}
        </div>`
      : '';
    row.className = 'flex items-start gap-3';
    row.innerHTML = `
      <img src="static/avatar.png" alt="coDY" class="w-8 h-8 rounded-full object-cover object-top border border-outline-variant/50 shrink-0 mt-0.5" onerror="this.style.display='none'"/>
      <div class="flex-1 min-w-0 flex flex-col gap-1.5">
        <div class="p-4 rounded-2xl rounded-tl-sm bg-surface-container-low border border-outline-variant/40 text-[14px] text-on-surface leading-relaxed">
          <div class="answer-slot">${renderMarkdown(m.content)}</div>
          ${sourcesHtml}
        </div>
        <div class="h-0.5 w-full rounded bg-surface-container overflow-hidden">
          <div class="h-full bg-gradient-to-r from-primary-container to-secondary" style="width:${pct}%"></div>
        </div>
        <div class="flex items-center gap-3 text-[11px] text-outline px-1">
          <span>${m.time}</span>
          <span>Độ khớp ${pct}%</span>
          ${m.mode ? `<span>· ${escapeHtml(m.mode)}</span>` : ''}
          <div class="ml-auto flex items-center gap-2">
            <button class="hover:text-on-surface" onclick="speakText(this)">Đọc</button>
            <button class="hover:text-on-surface" onclick="copyMsg(this)">Copy</button>
            <button class="hover:text-secondary" onclick="sendFeedback('up', this)">👍</button>
            <button class="hover:text-red-400" onclick="sendFeedback('down', this)">👎</button>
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

  const botMsg = { role: 'bot', content: 'Đang suy nghĩ...', time: getTime(), sources: [], confidence: 0, mode: '' };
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
      let buffer = '', accumulated = '', meta = {};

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
function openCommandModal() {
  const modal = document.getElementById('command-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  const inp = document.getElementById('cmd-search');
  inp.value = '';
  filterCommands('');
  setTimeout(() => inp.focus(), 40);
}
function closeCommandModal() {
  const modal = document.getElementById('command-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}
function filterCommands(q) {
  const list = document.getElementById('cmd-list');
  const norm = q.trim().toLowerCase();
  const items = COMMANDS.filter(c => !norm || c.label.toLowerCase().includes(norm) || c.hint.toLowerCase().includes(norm));
  list.innerHTML = '';
  items.forEach(c => {
    const btn = document.createElement('button');
    btn.className = 'flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-surface-container text-on-surface text-[13px] w-full text-left';
    btn.innerHTML = `
      <span class="flex items-center gap-2.5"><span class="material-symbols-outlined text-[18px] text-primary">${c.icon}</span>${escapeHtml(c.label)}</span>
      <span class="text-[11px] text-outline font-mono">${escapeHtml(c.hint)}</span>`;
    btn.onclick = () => { closeCommandModal(); c.action(); };
    list.appendChild(btn);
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
  recognition.onstart = () => { isRecording = true; btn.classList.add('text-red-400'); };
  recognition.onend = () => { isRecording = false; btn.classList.remove('text-red-400'); };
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
  const text = (btn.closest('[data-raw-text]')?.dataset.rawText || '').replace(/[#*`[\]()]/g, '');
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'vi-VN';
  window.speechSynthesis.speak(utter);
}
function copyMsg(btn) {
  navigator.clipboard.writeText(btn.closest('[data-raw-text]')?.dataset.rawText || '');
  showToast('Đã copy nội dung');
}
function sendFeedback(vote, btn) {
  if (backendOnline) {
    fetch('/api/feedback', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vote })
    }).catch(() => {});
  }
  btn.textContent = '✓';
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
  const m = document.getElementById(id);
  m.classList.remove('hidden');
  m.classList.add('flex');
  if (id === 'settings-modal') {
    const cfg = getSavedSettings();
    document.getElementById('llm-provider').value = cfg.provider || '';
    document.getElementById('llm-key').value = cfg.apiKey || '';
    document.getElementById('llm-model').value = cfg.model || '';
  }
}
function closeModal(id) {
  const m = document.getElementById(id);
  m.classList.add('hidden');
  m.classList.remove('flex');
}
function closeModalOnBackdrop(e, id) { if (e.target.id === id) closeModal(id); }

async function submitLead() {
  const name = document.getElementById('lead-name').value.trim();
  const email = document.getElementById('lead-email').value.trim();
  const company = document.getElementById('lead-company').value.trim();
  const role = document.getElementById('lead-role').value.trim();
  const message = document.getElementById('lead-msg').value.trim();
  if (!name || !email || !message) return showToast('Vui lòng nhập Tên, Email và Lời nhắn');

  if (!backendOnline) {
    window.location.href = `mailto:binhvo20055@gmail.com?subject=${encodeURIComponent(`[coDY Bot] ${role || 'Hợp tác'} - ${name}`)}&body=${encodeURIComponent(message)}`;
    closeModal('hire-modal');
    return;
  }

  try {
    const res = await fetch('/api/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, company, role, message })
    });
    const data = await res.json();
    if (data.ok) {
      closeModal('hire-modal');
      ['lead-name', 'lead-email', 'lead-company', 'lead-role', 'lead-msg'].forEach(id => {
        document.getElementById(id).value = '';
      });
      showToast('Đã gửi thông tin! Võ Duy Bình sẽ phản hồi sớm.');
    } else {
      showToast(data.error || 'Không gửi được thông tin');
    }
  } catch {
    showToast('Lỗi kết nối server');
  }
}

// ===== UTILS =====
function getTime() { return new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }); }
function autoResize(el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 120) + 'px'; }
function handleKey(e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMsg(); } }
function scrollToBottom() { window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }); }
function toggleTheme() {
  isDark = !isDark;
  document.documentElement.classList.toggle('dark', isDark);
  const icon = document.getElementById('theme-icon');
  if (icon) icon.textContent = isDark ? 'dark_mode' : 'light_mode';
}
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.remove('opacity-0', 'translate-y-4');
  t.classList.add('opacity-100', 'translate-y-0');
  setTimeout(() => {
    t.classList.add('opacity-0', 'translate-y-4');
    t.classList.remove('opacity-100', 'translate-y-0');
  }, 2500);
}
function exportChat(ext = 'md') {
  const s = getActiveSession();
  if (!s.messages.length) return showToast('Chưa có tin nhắn nào!');
  let out = `# Chat với coDY AI — ${s.title}\n\n`;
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
    openCommandModal();
  } else if (e.key === 'Escape') {
    closeCommandModal();
    closeModal('settings-modal');
    closeModal('knowledge-modal');
  }
});

document.addEventListener('DOMContentLoaded', () => {
  const bar = document.getElementById('chips-bar');
  CHIPS.forEach(c => {
    const btn = document.createElement('button');
    btn.className = `shrink-0 px-3 py-1 rounded-full bg-surface-container/80 hover:bg-surface-container-high border border-outline-variant/40 text-on-surface-variant ${c.color} text-[12px] font-medium transition-all`;
    btn.textContent = c.label;
    btn.onclick = () => quickAsk(c.q);
    bar.appendChild(btn);
  });
  renderSessions();
  renderMessages();
  renderPluginsView();
  updateStats();
  document.getElementById('user-input').focus();
});
