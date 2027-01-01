import { normalizeText } from '../../core/vietnamese.js';

const PROJECTS = [
  {
    name: 'AI Content Generator Pro',
    desc: 'AI-powered tool tạo content tự động cho social media, multi-platform generation, smart hashtag, performance analytics.',
    stack: ['Python', 'OpenAI GPT-4', 'FastAPI', 'React', 'TailwindCSS', 'MongoDB']
  },
  {
    name: 'Social Growth Suite',
    desc: 'Automation suite cho social media: multi-account management, smart auto-reply chatbot, growth analytics.',
    stack: ['Node.js', 'TypeScript', 'Express', 'Puppeteer', 'Redis', 'PostgreSQL']
  },
  {
    name: 'E-commerce Analytics Pro',
    desc: 'Real-time analytics platform: sales tracking, customer behavior analysis, revenue forecasting.',
    stack: ['Next.js 14', 'TypeScript', 'PostgreSQL', 'Redis', 'AWS', 'Chart.js']
  },
  {
    name: 'AI Video Script Studio',
    desc: 'AI script generator cho content creators: GPT-4 powered, SEO optimization, scene breakdown.',
    stack: ['Python', 'FastAPI', 'OpenAI', 'React', 'Redux', 'MongoDB', 'Docker']
  }
];

export const projectExplorerPlugin = {
  name: 'project-explorer',
  version: '1.0.0',
  description: 'Lọc và khám phá các dự án nổi bật theo tech stack (/projects)',
  priority: 25,
  triggers: ['/projects', 'du an theo', 'project stack'],

  match(query) {
    const q = query.trim().toLowerCase();
    const norm = normalizeText(query);
    return q.startsWith('/projects') || norm.includes('du an dung') || norm.includes('project stack');
  },

  async execute(query) {
    const filter = query.replace(/^\/projects\s*/i, '').trim().toLowerCase();
    const matched = filter && !query.toLowerCase().includes('du an dung')
      ? PROJECTS.filter(p =>
          p.name.toLowerCase().includes(filter) ||
          p.stack.some(s => s.toLowerCase().includes(filter))
        )
      : PROJECTS;

    if (!matched.length) {
      return {
        overrideReply: true,
        reply: `Không tìm thấy dự án nào dùng \`${filter}\`. Thử \`/projects python\`, \`/projects typescript\`, hoặc \`/projects\` để xem tất cả.`
      };
    }

    const lines = [
      `### 🚀 Dự án nổi bật${filter && !query.toLowerCase().includes('du an dung') ? ` (lọc: ${filter})` : ''}`,
      ...matched.map(p => `- **${p.name}**: ${p.desc}\n  - *Tech:* ${p.stack.map(s => `\`${s}\``).join(' ')}`)
    ];

    return { overrideReply: true, reply: lines.join('\n') };
  }
};
