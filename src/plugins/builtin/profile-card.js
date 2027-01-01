import { normalizeText } from '../../core/vietnamese.js';

export const profileCardPlugin = {
  name: 'profile-card',
  version: '1.0.0',
  description: 'Cung cấp thẻ liên hệ & social links có định dạng link đầy đủ',
  priority: 40,
  triggers: ['lien he', 'contact', 'social', 'beacons'],

  match(query) {
    const norm = normalizeText(query);
    return norm === 'lien he' || norm === 'contact';
  },

  async execute() {
    return {
      overrideReply: true,
      reply: [
        '### 📬 Thông tin liên hệ Võ Duy Bình (coDY)',
        '- **Email:** [binh.vd01500@sinhvien.hoasen.edu.vn](mailto:binh.vd01500@sinhvien.hoasen.edu.vn)',
        '- **Beacons (All links):** [beacons.ai/codybih](https://beacons.ai/codybih)',
        '- **GitHub:** [github.com/DYBInh2k5](https://github.com/DYBInh2k5)',
        '- **LinkedIn:** [linkedin.com/in/bình-võ-duy-5a9891308](https://www.linkedin.com/in/bình-võ-duy-5a9891308/)',
        '- **Facebook:** [facebook.com/binhdzkosai18cm](https://www.facebook.com/binhdzkosai18cm)',
        '- **Instagram / Threads:** `@codydyllian`',
        '',
        'Sẵn sàng hợp tác: **Dự án Freelance · Hợp tác Chiến lược · Diễn thuyết · Tư vấn Công nghệ**.'
      ].join('\n')
    };
  }
};
