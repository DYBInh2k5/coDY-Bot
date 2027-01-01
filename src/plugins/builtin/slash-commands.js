export const slashCommandsPlugin = {
  name: 'slash-commands',
  version: '2.0.0',
  description: 'Xử lý các lệnh nhanh (/help, /stats, /plugins, /skills, /contact)',
  priority: 10,
  triggers: ['/help', '/stats', '/plugins', '/skills', '/contact'],

  match(query) {
    const cmd = query.trim().split(/\s+/)[0].toLowerCase();
    return this.triggers.includes(cmd);
  },

  async execute(query, ctx) {
    const cmd = query.trim().split(/\s+/)[0].toLowerCase();

    if (cmd === '/help') {
      return {
        overrideReply: true,
        reply: [
          '### ⚡ Lệnh & Plugin hỗ trợ',
          '- `/help` — Xem danh sách lệnh',
          '- `/cv` hoặc `/resume` — Xem CV tóm tắt chuẩn Markdown',
          '- `/jd <nội dung JD>` — Chấm điểm độ phù hợp JD với hồ sơ',
          '- `/hire` — Đặt lịch phỏng vấn / gửi lời mời hợp tác',
          '- `/projects [tech]` — Lọc dự án theo công nghệ (vd: `/projects python`)',
          '- `/graph [topic]` — Khám phá mạng lưới tri thức Kỹ năng ↔ Dự án',
          '- `/music` — Hồ sơ sản xuất âm nhạc & YouTube',
          '- `/skills` — Tóm tắt nhanh tech stack của Võ Duy Bình',
          '- `/contact` — Thẻ thông tin liên hệ nhanh',
          '- `/stats` — Thống kê cơ sở tri thức & phiên chat',
          '- `/plugins` — Danh sách plugin đang kích hoạt',
          '- Hỏi `github` hoặc `repos` — Lấy thống kê GitHub trực tiếp của `DYBInh2k5`',
          '- Hỏi tuổi, ngày giờ, hoặc phép tính (`= 2 + 2`) — Tính toán trực tiếp'
        ].join('\n')
      };
    }

    if (cmd === '/stats') {
      const s = ctx.rag.getStats();
      return {
        overrideReply: true,
        reply: [
          '### 📊 Thống kê hệ thống',
          `- **Knowledge Files:** ${s.files} (${s.fileNames.join(', ')})`,
          `- **Chunks đã index:** ${s.chunks}`,
          `- **Kích thước từ vựng (BM25):** ${s.vocabSize} terms`,
          `- **Chế độ AI:** ${ctx.llm.isConfigured() ? `LLM (${ctx.llm.provider})` : 'Offline Hybrid RAG'}`,
          `- **Tin nhắn trong phiên:** ${ctx.history.length}`
        ].join('\n')
      };
    }

    if (cmd === '/plugins') {
      const list = ctx.plugins.list();
      return {
        overrideReply: true,
        reply: [
          '### 🧩 Plugins đang hoạt động',
          ...list.map(p => `- **${p.name}** \`v${p.version}\`: ${p.description}`)
        ].join('\n')
      };
    }

    if (cmd === '/contact') {
      return {
        overrideReply: true,
        reply: [
          '### 📬 Liên hệ Võ Duy Bình (coDY)',
          '- **Email:** [binh.vd01500@sinhvien.hoasen.edu.vn](mailto:binh.vd01500@sinhvien.hoasen.edu.vn)',
          '- **GitHub:** [github.com/DYBInh2k5](https://github.com/DYBInh2k5)',
          '- **LinkedIn:** [linkedin.com/in/bình-võ-duy-5a9891308](https://www.linkedin.com/in/bình-võ-duy-5a9891308/)',
          '- **All Links:** [beacons.ai/codybih](https://beacons.ai/codybih)',
          '- **Facebook:** [fb.com/binhdzkosai18cm](https://www.facebook.com/binhdzkosai18cm)'
        ].join('\n')
      };
    }

    if (cmd === '/skills') {
      return {
        overrideReply: true,
        reply: [
          '### 💻 Tech Stack nổi bật của Võ Duy Bình',
          '- **Languages:** JavaScript, TypeScript, Python, Java, C++, Go',
          '- **Frontend:** React, Next.js, Vue.js, Angular, Svelte, TailwindCSS',
          '- **Backend:** Node.js (Express, NestJS, Fastify), Python (FastAPI, Django), Spring Boot, Go (Gin/Fiber)',
          '- **AI/ML:** PyTorch, TensorFlow, LangChain, OpenAI GPT, Claude, Gemini, OpenCV, YOLO',
          '- **Cloud & DB:** AWS, GCP, Azure, Docker, Kubernetes, PostgreSQL, MongoDB, Redis'
        ].join('\n')
      };
    }

    return {
      overrideReply: true,
      reply: `Không nhận diện được lệnh \`${cmd}\`. Gõ \`/help\` để xem các lệnh hỗ trợ.`
    };
  }
};
