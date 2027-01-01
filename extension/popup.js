const msgs = document.getElementById('msgs');
const qInput = document.getElementById('q');
const apiInput = document.getElementById('apiUrl');
const sessionId = 'ext_' + Date.now();

function escapeHtml(str = '') {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function renderSimpleMd(md = '') {
  return escapeHtml(md)
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/g, '<a href="$2" target="_blank">$1</a>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/^### (.+)$/gm, '<strong>$1</strong>')
    .replace(/\n/g, '<br>');
}

function addMsg(role, text) {
  const div = document.createElement('div');
  div.className = `msg ${role}`;
  if (role === 'bot') div.innerHTML = renderSimpleMd(text);
  else div.textContent = text;
  msgs.appendChild(div);
  msgs.scrollTop = msgs.scrollHeight;
}

async function sendQuery(text) {
  const clean = text.trim();
  if (!clean) return;
  addMsg('user', clean);

  const base = apiInput.value.trim().replace(/\/$/, '');
  try {
    const res = await fetch(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: clean, sessionId })
    });
    const data = await res.json();
    addMsg('bot', data.reply || 'Không có phản hồi.');
  } catch {
    addMsg('bot', '❌ Không kết nối được server. Hãy chạy `npm start`.');
  }
}

document.getElementById('form').addEventListener('submit', e => {
  e.preventDefault();
  const text = qInput.value;
  qInput.value = '';
  sendQuery(text);
});

document.getElementById('clearBtn').addEventListener('click', () => {
  msgs.innerHTML = '<div class="msg bot">Đã xóa lịch sử. Hãy đặt câu hỏi mới!</div>';
});

document.querySelectorAll('.chip').forEach(el => {
  el.addEventListener('click', () => sendQuery(el.dataset.q));
});

if (typeof chrome !== 'undefined' && chrome?.storage?.local) {
  chrome.storage.local.get(['codyApiUrl', 'pendingQuery'], res => {
    if (res.codyApiUrl) apiInput.value = res.codyApiUrl;
    if (res.pendingQuery) {
      chrome.storage.local.remove('pendingQuery');
      sendQuery(res.pendingQuery);
    }
  });
  apiInput.addEventListener('change', () => {
    chrome.storage.local.set({ codyApiUrl: apiInput.value.trim() });
  });
}
