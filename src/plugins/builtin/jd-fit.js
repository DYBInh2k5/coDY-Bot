import { normalizeText } from '../../core/vietnamese.js';

const ROLE_PROFILES = [
  {
    role: 'IT Project Manager / BA / PO',
    keywords: ['pm', 'project manager', 'ba', 'business analyst', 'po', 'product owner', 'scrum', 'agile', 'brd', 'prd', 'srs', 'user story', 'uat', 'jira', 'stakeholder', 'rice', 'moscow', 'crm', 'erp'],
    highlight: 'IT PM & BA/PO tại Reputyze Asia (Menas Group: CRM, HRM, ERP, POS, SaaS), Agile/Scrum, BRD/PRD/SRS, UAT & Go-live.'
  },
  {
    role: 'Full-Stack / Front-end Developer',
    keywords: ['react', 'next.js', 'nextjs', 'typescript', 'javascript', 'node', 'node.js', 'express', 'tailwind', 'postgresql', 'sql', 'rest', 'api', 'php', 'wordpress', 'frontend', 'full-stack', 'fullstack'],
    highlight: 'HTQLLH (React/Node/PostgreSQL/VietQR production), DocuMind AI (Next.js 14/Supabase), ShopGenius AI, Microsoft for Startups FE Intern.'
  },
  {
    role: 'Mobile App Developer (Flutter)',
    keywords: ['flutter', 'dart', 'mobile', 'android', 'ios', 'figma', 'state management'],
    highlight: 'Mobile App Developer Intern tại Inkdev Việt Nam & Flutter Task Planner App (Android/iOS + backend Vercel).'
  },
  {
    role: 'AI & Automation Engineer',
    keywords: ['ai', 'llm', 'rag', 'python', 'n8n', 'automation', 'openai', 'gemini', 'pinecone', 'vector', 'deep learning', 'computer vision', 'prompt', 'copilot', 'cursor'],
    highlight: 'Vittel AI RACE 2026 (3 challenges), DocuMind AI (RAG + Pinecone), ViewfinderMedia (n8n pipelines), Prompt Firewall.'
  },
  {
    role: 'Data Analyst / QA',
    keywords: ['data', 'excel', 'pivot', 'vlookup', 'sql', 'dashboard', 'analytics', 'qa', 'qc', 'test', 'playwright', 'postman'],
    highlight: 'Data Analyst Intern tại FBNC (Excel Pivot/SQL dashboards), MOS, Playwright, Postman CLI & điều phối UAT.'
  }
];

export const jdFitPlugin = {
  name: 'jd-fit',
  version: '1.0.0',
  description: 'Đối chiếu JD với hồ sơ Võ Duy Bình và chấm điểm mức độ phù hợp (/jd <nội dung JD>)',
  priority: 18,
  triggers: ['/jd', '/fit'],

  match(query) {
    const q = query.trim().toLowerCase();
    const norm = normalizeText(query);
    return (
      q.startsWith('/jd') ||
      q.startsWith('/fit') ||
      (query.length > 120 && (norm.includes('job description') || norm.includes('yeu cau cong viec') || norm.includes('requirements')))
    );
  },

  async execute(query) {
    const jdText = query.replace(/^\/(jd|fit)\s*/i, '').trim();
    if (!jdText) {
      return {
        overrideReply: true,
        reply: [
          '### 🎯 JD Fit Analyzer',
          'Dán nội dung Job Description (JD) sau lệnh `/jd` để hệ thống tự đánh giá mức độ phù hợp của **Võ Duy Bình**:',
          '```',
          '/jd Tuyển IT BA / Project Coordinator biết Agile/Scrum, viết PRD/User Story, SQL, Jira...',
          '```'
        ].join('\n')
      };
    }

    const norm = normalizeText(jdText);
    const ranked = ROLE_PROFILES.map(profile => {
      const matched = profile.keywords.filter(kw => norm.includes(normalizeText(kw)));
      const ratio = matched.length / Math.min(profile.keywords.length, 6);
      const score = Math.min(98, Math.max(25, Math.round(ratio * 100)));
      return { ...profile, matched, score };
    }).sort((a, b) => b.score - a.score);

    const best = ranked[0];
    const topMatches = ranked.filter(r => r.matched.length > 0).slice(0, 3);

    const lines = [
      `### 🎯 Đánh giá mức độ phù hợp JD — Võ Duy Bình`,
      `- **Vị trí khớp nhất:** **${best.role}** (Độ khớp ước tính: **${best.score}%**)`,
      `- **Kinh nghiệm / Dự án đối chứng:** ${best.highlight}`,
      '',
      '**Từ khóa khớp theo nhóm năng lực:**',
      ...(topMatches.length
        ? topMatches.map(m => `- **${m.role}** (${m.score}%): ${m.matched.map(k => `\`${k}\``).join(' ')}`)
        : ['- Chưa nhận diện từ khóa kỹ thuật cụ thể trong đoạn JD này, nhưng Võ Duy Bình sẵn sàng trao đổi trực tiếp qua `/contact`.']),
      '',
      '💡 *Gõ `/cv` để lấy bản tóm tắt CV chuẩn hoặc bấm nút **Hợp tác / Phỏng vấn** để liên hệ ngay.*'
    ];

    return {
      overrideReply: true,
      reply: lines.join('\n')
    };
  }
};
