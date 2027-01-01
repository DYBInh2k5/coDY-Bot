export const resumeExportPlugin = {
  name: 'resume-export',
  version: '1.0.0',
  description: 'Tạo tóm tắt CV / Portfolio chuẩn Markdown (/cv hoặc /resume)',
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
        '- **Vai trò:** Full Stack Developer & AI Specialist · Sinh viên ĐH Hoa Sen (TP.HCM)',
        '- **Ngôn ngữ lập trình:** JavaScript, TypeScript, Python, Java, C++, Go',
        '- **Chuyên môn:** Full Stack Web (React/Next.js, Node.js/FastAPI/Spring Boot), AI/ML (PyTorch, TensorFlow, LangChain, LLM), Cloud & DevOps (AWS, GCP, Docker, K8s)',
        '- **Chứng chỉ tiêu biểu:** AWS Solutions Architect Associate, GCP Cloud Architect, Azure AZ-900, CompTIA Security+, IELTS 6.0, TOEIC 650, MOS Expert',
        '- **Dự án:** AI Content Generator Pro, Social Growth Suite, E-commerce Analytics Pro, AI Video Script Studio',
        '- **Liên hệ:** [binh.vd01500@sinhvien.hoasen.edu.vn](mailto:binh.vd01500@sinhvien.hoasen.edu.vn) · [GitHub](https://github.com/DYBInh2k5) · [LinkedIn](https://www.linkedin.com/in/bình-võ-duy-5a9891308/)'
      ].join('\n')
    };
  }
};
