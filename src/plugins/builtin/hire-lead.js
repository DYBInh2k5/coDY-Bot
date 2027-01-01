export const hireLeadPlugin = {
  name: 'hire-lead',
  version: '1.0.0',
  description: 'Mở hướng dẫn đặt lịch phỏng vấn / gửi thông tin hợp tác (/hire hoặc /book)',
  priority: 16,
  triggers: ['/hire', '/book', '/interview'],

  match(query) {
    const cmd = query.trim().split(/\s+/)[0].toLowerCase();
    return this.triggers.includes(cmd);
  },

  async execute() {
    return {
      overrideReply: true,
      reply: [
        '### 🤝 Kết nối phỏng vấn & Hợp tác với Võ Duy Bình',
        '- **Sẵn sàng làm việc:** Ngay lập tức (On-site / Hybrid / Remote · TP.HCM hoặc Quốc tế)',
        '- **Email trực tiếp:** [binhvo20055@gmail.com](mailto:binhvo20055@gmail.com)',
        '- **Điện thoại / Zalo:** `+84 981 316 779`',
        '- **CV Hub:** [dybinh2k5.github.io/CV-IT-](https://dybinh2k5.github.io/CV-IT-/)',
        '',
        'Bạn có thể bấm nút **🤝 Hợp tác / Phỏng vấn** trên giao diện (hoặc gửi `POST /api/leads`) để để lại lời nhắn trực tiếp vào hệ thống!'
      ].join('\n')
    };
  }
};
