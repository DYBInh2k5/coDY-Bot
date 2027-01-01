(() => {
  const scriptTag = document.currentScript;
  const apiBase = (scriptTag?.getAttribute('data-api') || window.location.origin).replace(/\/$/, '');
  const title = scriptTag?.getAttribute('data-title') || 'coDY Bot';

  const host = document.createElement('div');
  host.id = 'cody-bot-widget-host';
  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>
      :host { all: initial; font-family: 'Segoe UI', system-ui, sans-serif; }
      .fab { position: fixed; bottom: 22px; right: 22px; width: 56px; height: 56px; border-radius: 50%;
        background: linear-gradient(135deg, #6366f1, #8b5cf6); color: #fff; border: none; cursor: pointer;
        box-shadow: 0 8px 24px rgba(99,102,241,0.45); font-size: 24px; z-index: 999999; transition: transform .2s; }
      .fab:hover { transform: scale(1.07); }
      .panel { position: fixed; bottom: 88px; right: 22px; width: 350px; max-width: calc(100vw - 32px); height: 470px;
        background: #131320; color: #e2e8f0; border: 1px solid #262642; border-radius: 16px;
        display: none; flex-direction: column; overflow: hidden; box-shadow: 0 12px 40px rgba(0,0,0,0.5); z-index: 999999; }
      .panel.open { display: flex; }
      .head { padding: 12px 14px; background: #1a1a2e; border-bottom: 1px solid #262642; display: flex; align-items: center; justify-content: space-between; font-weight: 600; font-size: 14px; }
      .close { background: none; border: none; color: #94a3b8; cursor: pointer; font-size: 16px; }
      .msgs { flex: 1; overflow-y: auto; padding: 12px; display: flex; flex-direction: column; gap: 10px; font-size: 13px; }
      .msg { padding: 9px 12px; border-radius: 12px; max-width: 85%; line-height: 1.5; white-space: pre-wrap; word-break: break-word; }
      .msg.user { align-self: flex-end; background: linear-gradient(135deg, #6366f1, #8b5cf6); color: #fff; }
      .msg.bot { align-self: flex-start; background: #1a1a2e; border: 1px solid #262642; }
      .foot { padding: 10px; border-top: 1px solid #262642; display: flex; gap: 8px; background: #131320; }
      input { flex: 1; background: #1a1a2e; border: 1px solid #262642; border-radius: 10px; padding: 8px 10px; color: #e2e8f0; font-size: 13px; outline: none; }
      .send { background: #6366f1; color: #fff; border: none; border-radius: 10px; padding: 0 14px; cursor: pointer; font-weight: 600; }
    </style>
    <button class="fab" id="fab" title="Chat với ${title}">🤖</button>
    <div class="panel" id="panel">
      <div class="head"><span>🤖 ${title}</span><button class="close" id="close">✕</button></div>
      <div class="msgs" id="msgs"><div class="msg bot">Xin chào! Hỏi tôi bất cứ điều gì về Võ Duy Bình.</div></div>
      <form class="foot" id="form">
        <input id="inp" placeholder="Nhập câu hỏi..." autocomplete="off" />
        <button class="send" type="submit">Gửi</button>
      </form>
    </div>
  `;

  const panel = shadow.getElementById('panel');
  const msgs = shadow.getElementById('msgs');
  const inp = shadow.getElementById('inp');
  const sessionId = 'widget_' + Math.random().toString(36).slice(2, 10);

  shadow.getElementById('fab').onclick = () => panel.classList.toggle('open');
  shadow.getElementById('close').onclick = () => panel.classList.remove('open');

  function addMsg(role, text) {
    const div = document.createElement('div');
    div.className = `msg ${role}`;
    div.textContent = text;
    msgs.appendChild(div);
    msgs.scrollTop = msgs.scrollHeight;
  }

  shadow.getElementById('form').onsubmit = async e => {
    e.preventDefault();
    const text = inp.value.trim();
    if (!text) return;
    inp.value = '';
    addMsg('user', text);
    try {
      const res = await fetch(`${apiBase}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, sessionId })
      });
      const data = await res.json();
      addMsg('bot', data.reply || 'Không có phản hồi.');
    } catch {
      addMsg('bot', '❌ Không kết nối được tới coDY Bot server.');
    }
  };
})();
