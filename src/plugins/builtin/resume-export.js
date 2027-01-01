export const resumeExportPlugin = {
  name: 'resume-export',
  version: '2.0.0',
  description: 'Tạo tóm tắt CV chuẩn ATS / Portfolio Markdown (/cv hoặc /resume)',
  priority: 15,
  triggers: ['/cv', '/resume'],

  match(query) {
    const cmd = query.trim().split(/\s+/)[0].toLowerCase();
    return cmd === '/cv' || cmd === '/resume';
  },

  async execute() {
    return {
      overrideReply: true,
      reply: [
        '### 📄 CV Tóm tắt — Võ Duy Bình (coDY)',
        '- **Vai trò:** IT Project Manager · BA / PO · Full-Stack & Flutter Dev · AI Automation',
        '- **Học vấn:** ĐH Hoa Sen — Software Engineering (`10/2023 – 12/2026`, tốt nghiệp `03/2027`, **GPA 3.2/4.0**)',
        '- **Kinh nghiệm nổi bật:** IT PM/BA/PO @ Reputyze Asia (Menas Group: CRM/HRM/ERP/POS/SaaS), AI Automation @ ViewfinderMedia (n8n), Data Analyst @ FBNC, Flutter Dev @ Inkdev, FE Intern @ Microsoft for Startups, IT Helpdesk',
        '- **Dự án tiêu biểu:** HTQLLH (React/Node/PostgreSQL/VietQR), DocuMind AI (Next.js/RAG), ShopGenius AI, Flutter Task Planner, Vittel AI RACE 2026 (3 challenges)',
        '- **Chứng chỉ & Ngoại ngữ:** IELTS 6.0 · MOS (Microsoft Office Specialist) · English & Vietnamese fluent',
        '- **Liên hệ:** [binhvo20055@gmail.com](mailto:binhvo20055@gmail.com) · `+84 981 316 779` · [voduybinh272005.me](https://www.voduybinh272005.me/) · [CV Hub](https://dybinh2k5.github.io/CV-IT-/)'
      ].join('\n')
    };
  }
};
