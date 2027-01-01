import { normalizeText } from '../../core/vietnamese.js';

export const datetimeCalcPlugin = {
  name: 'datetime-calc',
  version: '1.0.0',
  description: 'Tính tuổi chính xác của Võ Duy Bình, ngày giờ hiện tại và biểu thức toán học',
  priority: 20,
  triggers: ['bao nhieu tuoi', 'may tuoi', 'hom nay ngay', 'bay gio may gio', '='],

  match(query) {
    const norm = normalizeText(query);
    return (
      query.trim().startsWith('=') ||
      norm.includes('bao nhieu tuoi') ||
      norm.includes('may tuoi') ||
      norm.includes('hom nay ngay') ||
      norm.includes('may gio')
    );
  },

  async execute(query) {
    const trimmed = query.trim();
    if (trimmed.startsWith('=')) {
      const expr = trimmed.slice(1).trim();
      if (/^[0-9+\-*/().\s%^]+$/.test(expr)) {
        try {
          const safeExpr = expr.replace(/\^/g, '**');
          const result = Function(`"use strict"; return (${safeExpr})`)();
          if (typeof result === 'number' && Number.isFinite(result)) {
            return {
              overrideReply: true,
              reply: `🧮 **Kết quả:** \`${expr}\` = **${result}**`
            };
          }
        } catch {
          return {
            overrideReply: true,
            reply: `❌ Biểu thức \`${expr}\` không hợp lệ.`
          };
        }
      }
    }

    const norm = normalizeText(query);
    const now = new Date();

    if (norm.includes('tuoi')) {
      const birth = new Date(2005, 6, 2); // 02/07/2005
      let age = now.getFullYear() - birth.getFullYear();
      const m = now.getMonth() - birth.getMonth();
      if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) {
        age--;
      }
      return {
        context: `Võ Duy Bình sinh ngày 02/07/2005. Tính đến hôm nay (${now.toLocaleDateString('vi-VN')}), Bình ${age} tuổi.`,
        reply: `🎂 **Võ Duy Bình** sinh ngày **02/07/2005** — hiện tại **${age} tuổi** (tính đến ${now.toLocaleDateString('vi-VN')}).`,
        overrideReply: false
      };
    }

    if (norm.includes('hom nay ngay') || norm.includes('may gio')) {
      return {
        overrideReply: true,
        reply: `🕒 Hiện tại là **${now.toLocaleTimeString('vi-VN')}**, ngày **${now.toLocaleDateString('vi-VN')}**.`
      };
    }

    return null;
  }
};
