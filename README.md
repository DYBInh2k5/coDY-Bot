# 🤖 coDY Bot v2.0 — Hệ thống AI Knowledge & Chat toàn diện

Hệ thống chatbot hỏi đáp thông minh được xây dựng lại toàn diện cho **Võ Duy Bình (coDY)** — Full Stack Developer & AI Specialist.  
Kiến trúc **Single Source of Truth** từ `data/*.md`, chạy **0-dependency** trên Node.js 20+, hỗ trợ **Hybrid BM25 RAG** (tiếng Việt có/không dấu + mở rộng từ đồng nghĩa), **Multi-provider LLM**, **Plugin System**, **CLI**, **Web UI (SSE Streaming + Voice + Multi-session)**, **Embeddable Widget**, và **Chrome/Edge Extension**.

---

## ✨ Tính năng nổi bật

- 🧠 **Hybrid BM25 RAG Engine:** Phân cấp heading `# / ## / ###`, hỗ trợ tiếng Việt có dấu & không dấu, bigrams, title-boost và query expansion.
- 🤖 **Multi-Provider LLM (tùy chọn):** Hỗ trợ **Google Gemini**, **OpenAI**, **Groq**, **Ollama**. Tự động fallback về **Offline Hybrid RAG** khi không có API key.
- 🧩 **Hệ thống Plugin mở rộng (`src/plugins/`):**
  - `slash-commands`: `/help`, `/stats`, `/plugins`, `/skills`, `/contact`
  - `datetime-calc`: Tính tuổi chính xác, ngày giờ hiện tại, máy tính biểu thức (`= 2 + 2`)
  - `github-live`: Lấy thông tin & repos mới nhất từ GitHub `DYBInh2k5`
  - `profile-card`: Thẻ thông tin liên hệ nhanh
- 💻 **CLI Tool (`cody`):** `cody ask`, `cody chat`, `cody serve`, `cody train`, `cody build`, `cody stats`, `cody plugins`.
- 🌐 **Web UI hiện đại:** Multi-session (`localStorage`), SSE Streaming, Markdown renderer, Voice Input/Output, Quản lý tri thức trực tiếp trên web, Dark/Light mode, Xuất `.md`.
- 🔌 **Embeddable Widget (`widget/cody-widget.js`):** Shadow-DOM isolated floating chat widget nhúng vào bất kỳ website nào.
- 🧩 **Browser Extension (`extension/`):** Manifest V3 extension cho Chrome/Edge.
- 🚀 **Đồng bộ GitHub Pages tự động:** `npm run build:pages` biên dịch `data/*.md` thành `static/knowledge-bundle.js`.

---

## 🚀 Cài đặt & Sử dụng

### 1. Yêu cầu
- Node.js >= 20.0.0 (khuyến nghị v22+, không cần `npm install` thư viện ngoài).

### 2. Chạy Web UI & API Server

```bash
npm run train
npm start
```

Mở trình duyệt tại **http://localhost:5000**

*(Tùy chọn)* Copy `.env.example` thành `.env` để cấu hình `LLM_PROVIDER` (`gemini`, `openai`, `groq`, `ollama`) và `LLM_API_KEY`.

### 3. Sử dụng CLI

```bash
node bin/cody.js help
node bin/cody.js ask "Kỹ năng lập trình của Bình?"
node bin/cody.js chat
node bin/cody.js build
```

### 4. Nhúng Chat Widget vào website khác

```html
<script src="http://localhost:5000/widget/cody-widget.js" data-api="http://localhost:5000"></script>
```

### 5. Cài Browser Extension (Chrome / Edge)
1. Mở `chrome://extensions/` và bật **Developer mode**.
2. Chọn **Load unpacked** → chọn thư mục `extension/`.

### 6. Chạy Automated Tests

```bash
npm test
```

---

## 📁 Cấu trúc thư mục

```
coDY-Bot/
├── bin/cody.js                    # CLI entrypoint
├── data/vo_duy_binh.md            # Single Source of Truth (Markdown)
├── extension/                     # Manifest V3 Browser Extension
├── models/knowledge.json          # Indexed knowledge (auto-generated)
├── src/
│   ├── cli/                       # train.js, build-pages.js
│   ├── core/                      # vietnamese.js, chunker.js, rag-engine.js, llm-provider.js, chat-service.js
│   ├── plugins/                   # registry.js + builtin plugins
│   └── server/app.js              # HTTP API Server + SSE Streaming
├── static/                        # Web UI + knowledge-bundle.js
├── tests/                         # Node built-in test suite
├── widget/cody-widget.js          # Shadow-DOM Embeddable Widget
└── index.html                     # GitHub Pages entry
```

---

## 👤 Tác giả

**Võ Duy Bình (coDY)** — MIT © 2026–2027
