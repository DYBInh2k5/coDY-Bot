// ===== STATE =====
let isDark = true;
let sidebarOpen = true;
let isLoading = false;
let chatLog = []; // for export

// ===== CHIPS =====
const CHIPS = [
  "Võ Duy Bình là ai?", "Kỹ năng lập trình?", "Kênh TikTok?",
  "Dự án nổi bật?", "Chứng chỉ & bằng cấp?", "Liên hệ qua đâu?",
  "Sở thích của Bình?", "Kinh nghiệm làm việc?", "AI tools sử dụng?",
  "Mục tiêu tương lai?", "Hoạt động tình nguyện?", "Sản xuất âm nhạc?",
  "Học trường nào?", "Ngôn ngữ biết?", "Dự án AI?"
];

function initChips() {
  const bar = document.getElementById('chips-bar');
  CHIPS.forEach(c => {
    const el = document.createElement('div');
    el.className = 'chip';
    el.textContent = c;
    el.onclick = () => quickAsk(c);
    bar.appendChild(el);
  });
}

// ===== UTILS =====
function getTime() {
  return new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

function autoResize(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 120) + 'px';
}

function handleKey(e) {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMsg(); }
}

function scrollToBottom() {
  const box = document.getElementById('messages');
  box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
}

function showToast(msg) {
  let t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    t.className = 'toast';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2500);
}

// ===== THEME =====
function toggleTheme() {
  isDark = !isDark;
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  document.getElementById('theme-btn').textContent = isDark ? '🌙' : '☀️';
  showToast(isDark ? '🌙 Dark mode' : '☀️ Light mode');
}

// ===== SIDEBAR =====
function toggleSidebar() {
  sidebarOpen = !sidebarOpen;
  const sb = document.getElementById('sidebar');
  sb.classList.toggle('collapsed', !sidebarOpen);
}

// ===== MESSAGES =====
function addUserMsg(text) {
  const box = document.getElementById('messages');
  const time = getTime();
  chatLog.push({ role: 'user', text, time });

  const row = document.createElement('div');
  row.className = 'msg-row user';
  row.innerHTML = `
    <div class="msg-av">🙋</div>
    <div class="msg-body">
      <div class="bubble">${escapeHtml(text)}</div>
      <div class="msg-meta"><span>${time}</span></div>
    </div>`;
  box.appendChild(row);
  scrollToBottom();
}

function addBotMsg(reply, sources, confidence) {
  const box = document.getElementById('messages');
  const time = getTime();
  chatLog.push({ role: 'bot', text: reply, time, sources });

  const row = document.createElement('div');
  row.className = 'msg-row bot';

  // Format reply: [Section Title] → section tag
  let formatted = escapeHtml(reply)
    .replace(/\[(.+?)\]\n/g, '<span class="section-title">📌 $1</span>\n')
    .replace(/\n/g, '<br>');

  // Sources
  let sourcesHtml = '';
  if (sources && sources.length > 0) {
    const tags = sources.map(s => `<span class="source-tag">📂 ${escapeHtml(s)}</span>`).join('');
    sourcesHtml = `<div class="sources">🔍 Nguồn: ${tags}</div>`;
  }

  // Confidence bar
  const pct = Math.min(confidence || 0, 100);
  const confHtml = `<div class="confidence-bar"><div class="confidence-fill" style="width:${pct}%"></div></div>`;

  row.innerHTML = `
    <div class="msg-av"><img src="/static/avatar.png" alt="coDY" style="width:34px;height:34px;border-radius:50%;object-fit:cover;object-position:top;border:1.5px solid var(--primary)"></div>
    <div class="msg-body">
      <div class="bubble">
        <div class="answer-text">${formatted}</div>
        ${sourcesHtml}
      </div>
      ${confHtml}
      <div class="msg-meta"><span>${time}</span><span>Độ khớp: ${pct}%</span></div>
    </div>`;

  box.appendChild(row);
  scrollToBottom();
  updateStats();
}

function showTyping() {
  const box = document.getElementById('messages');
  const row = document.createElement('div');
  row.className = 'typing-row'; row.id = 'typing';
  row.innerHTML = `
    <div class="msg-av"><img src="/static/avatar.png" alt="coDY" style="width:34px;height:34px;border-radius:50%;object-fit:cover;object-position:top;border:1.5px solid var(--primary)"></div>
    <div class="typing-bubble"><div class="dot"></div><div class="dot"></div><div class="dot"></div></div>`;
  box.appendChild(row);
  scrollToBottom();
}

function hideTyping() {
  const t = document.getElementById('typing');
  if (t) t.remove();
}

function escapeHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ===== SEND =====
async function sendMsg() {
  if (isLoading) return;
  const input = document.getElementById('user-input');
  const text = input.value.trim();
  if (!text) return;

  input.value = '';
  input.style.height = 'auto';
  isLoading = true;
  document.getElementById('send-btn').disabled = true;

  addUserMsg(text);
  showTyping();

  try {
    const res = await fetch('/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text })
    });
    const data = await res.json();
    hideTyping();
    addBotMsg(data.reply, data.sources, data.confidence);
  } catch (e) {
    hideTyping();
    addBotMsg('❌ Lỗi kết nối server. Vui lòng thử lại.', [], 0);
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

// ===== CLEAR =====
function clearChat() {
  if (!confirm('Xóa toàn bộ lịch sử chat?')) return;
  chatLog = [];
  fetch('/clear', { method: 'POST' });
  const box = document.getElementById('messages');
  box.innerHTML = `
    <div class="welcome-card">
      <div class="wc-avatar">🤖</div>
      <h3>Xin chào! Tôi là <strong>coDY Bot</strong></h3>
      <p>Hỏi tôi bất cứ điều gì về <strong>Võ Duy Bình</strong> — kỹ năng, dự án, chứng chỉ, liên hệ, sở thích...</p>
      <div class="wc-chips">
        <span class="wc-chip" onclick="quickAsk('Võ Duy Bình là ai?')">👤 Giới thiệu</span>
        <span class="wc-chip" onclick="quickAsk('Kỹ năng lập trình của Bình?')">💻 Kỹ năng</span>
        <span class="wc-chip" onclick="quickAsk('Dự án nổi bật?')">🚀 Dự án</span>
        <span class="wc-chip" onclick="quickAsk('Liên hệ Bình qua đâu?')">📬 Liên hệ</span>
      </div>
    </div>`;
  updateStats();
  showToast('🗑️ Đã xóa lịch sử chat');
}

// ===== EXPORT =====
function exportChat() {
  if (chatLog.length === 0) { showToast('Chưa có tin nhắn nào!'); return; }
  let txt = `=== Chat với coDY Bot - Võ Duy Bình ===\nXuất lúc: ${new Date().toLocaleString('vi-VN')}\n\n`;
  chatLog.forEach(m => {
    const role = m.role === 'user' ? '🙋 Bạn' : '🤖 coDY Bot';
    txt += `[${m.time}] ${role}:\n${m.text}\n\n`;
  });
  const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `chat-cody-${Date.now()}.txt`;
  a.click();
  showToast('📥 Đã xuất chat!');
}

// ===== STATS =====
async function updateStats() {
  try {
    const res = await fetch('/stats');
    const data = await res.json();
    document.getElementById('stat-chunks').textContent = data.chunks;
    document.getElementById('stat-vocab').textContent = data.vocab_size >= 1000
      ? (data.vocab_size / 1000).toFixed(1) + 'k'
      : data.vocab_size;
    document.getElementById('stat-msgs').textContent = data.messages;
  } catch (e) {}
}

// ===== INIT =====
document.addEventListener('DOMContentLoaded', () => {
  initChips();
  updateStats();
  document.getElementById('user-input').focus();

  // Auto-collapse sidebar on mobile
  if (window.innerWidth < 640) {
    sidebarOpen = false;
    document.getElementById('sidebar').classList.add('collapsed');
  }
});
