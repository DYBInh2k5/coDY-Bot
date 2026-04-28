# 🤖 coDY Bot — Chatbot của Võ Duy Bình

Chatbot hỏi đáp thông minh, tự train từ file `.md`, không cần API key hay GPU.  
Được xây dựng bởi **Võ Duy Bình (coDY)** — Full Stack Developer & AI Specialist.

![Python](https://img.shields.io/badge/Python-3.8+-blue?style=flat-square&logo=python)
![License](https://img.shields.io/badge/License-MIT-green?style=flat-square)
![Status](https://img.shields.io/badge/Status-Active-success?style=flat-square)

---

## ✨ Tính năng

- 🧠 **Tự train** từ file `.md` — không cần API, không cần GPU
- 🔍 **TF-IDF search** — tìm kiếm ngữ nghĩa theo section
- 💬 **Web UI đẹp** — dark/light mode, sidebar profile, typing indicator
- 📊 **Confidence bar** — hiển thị độ khớp của câu trả lời
- 📥 **Xuất chat** ra file `.txt`
- 📱 **Responsive** — hoạt động tốt trên mobile
- ⚡ **Thuần Python** — không phụ thuộc Flask hay framework nặng

---

## 🚀 Cài đặt & Chạy

### 1. Clone repo

```bash
git clone https://github.com/DYBInh2k5/cody-bot.git
cd cody-bot
```

### 2. Cài thư viện

```bash
pip install -r requirements.txt
```

### 3. Thêm dữ liệu

Đặt các file `.md` vào thư mục `data/`. Ví dụ: `data/profile.md`, `data/projects.md`

### 4. Train

```bash
python train.py
```

### 5. Chạy web

```bash
python app.py
```

Mở trình duyệt tại **http://localhost:5000**

---

## 📁 Cấu trúc project

```
cody-bot/
├── data/                   # File .md chứa dữ liệu
│   └── vo_duy_binh.md
├── models/                 # Model sau khi train (auto-generated)
│   └── model.pkl
├── static/                 # Frontend assets
│   ├── index.html
│   ├── style.css
│   ├── app.js
│   └── avatar.png
├── train.py                # Script train dữ liệu
├── chatbot.py              # Logic chatbot (TF-IDF search)
├── app.py                  # Web server (built-in HTTP)
└── requirements.txt
```

---

## ⚙️ Cách hoạt động

```
File .md  →  Chia theo section  →  TF-IDF vectors  →  FAISS-like search  →  Trả lời
```

1. `train.py` đọc tất cả file `.md` trong `data/`
2. Chia text theo heading `##` để giữ ngữ cảnh
3. Tính TF-IDF vector cho từng chunk
4. Lưu vào `models/model.pkl`
5. Khi hỏi → tính cosine similarity → trả về top chunks liên quan nhất

---

## 📝 Thêm dữ liệu mới

Chỉ cần thêm hoặc chỉnh file `.md` trong `data/` rồi chạy lại:

```bash
python train.py
```

---

## 🛠️ Tech Stack

| Layer | Tech |
|-------|------|
| Backend | Python 3.8+, Built-in HTTP Server |
| Search | TF-IDF + Cosine Similarity |
| Frontend | Vanilla HTML/CSS/JS |
| Data | Markdown files |

---

## 👤 Tác giả

**Võ Duy Bình (coDY)**  
Full Stack Developer · AI Specialist · Content Creator

- 🌐 [beacons.ai/codybih](https://beacons.ai/codybih)
- 💼 [LinkedIn](https://www.linkedin.com/in/bình-võ-duy-5a9891308/)
- 🐙 [GitHub](https://github.com/DYBInh2k5)
- 📧 binh.vd01500@sinhvien.hoasen.edu.vn

---

## 📄 License

MIT © 2026 Võ Duy Bình
