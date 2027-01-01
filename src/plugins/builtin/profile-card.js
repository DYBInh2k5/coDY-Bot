import { normalizeText } from '../../core/vietnamese.js';

export const profileCardPlugin = {
  name: 'profile-card',
  version: '2.0.0',
  description: 'Cung cấp thẻ liên hệ & social links đầy đủ của Võ Duy Bình',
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
        '- **Email:** [binhvo20055@gmail.com](mailto:binhvo20055@gmail.com) · [binh.vd01500@sinhvien.hoasen.edu.vn](mailto:binh.vd01500@sinhvien.hoasen.edu.vn)',
        '- **Điện thoại / Zalo:** `+84 981 316 779`',
        '- **Portfolio:** [voduybinh272005.me](https://www.voduybinh272005.me/)',
        '- **CV Hub:** [dybinh2k5.github.io/CV-IT-](https://dybinh2k5.github.io/CV-IT-/)',
        '- **GitHub:** [github.com/DYBInh2k5](https://github.com/DYBInh2k5) · [github.com/binhvo20055-cloud](https://github.com/binhvo20055-cloud)',
        '- **LinkedIn:** [linkedin.com/in/bình-võ-duy-5a9891308](https://www.linkedin.com/in/bình-võ-duy-5a9891308/)',
        '- **Beacons:** [beacons.ai/codybih](https://beacons.ai/codybih)',
        '',
        'Sẵn sàng hợp tác: **IT PM / BA / PO · Full-Stack / Flutter Dev · AI & Automation** (On-site / Hybrid / Remote).'
      ].join('\n')
    };
  }
};
