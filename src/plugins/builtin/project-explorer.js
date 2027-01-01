import { normalizeText } from '../../core/vietnamese.js';

const PROJECTS = [
  {
    name: 'Hệ thống Quản lý Trường học (HTQLLH)',
    desc: 'Full-stack production system đang vận hành tại trường (RBAC, REST API, thanh toán VietQR).',
    stack: ['React', 'Tailwind', 'Node.js', 'Express', 'PostgreSQL', 'VietQR', 'Vercel'],
    url: 'https://htqllh-frontend.vercel.app'
  },
  {
    name: 'DocuMind AI',
    desc: 'Nền tảng phân tích & hỏi đáp tài liệu thông minh (RAG + vector search).',
    stack: ['Next.js 14', 'TypeScript', 'Supabase', 'Pinecone', 'OpenAI', 'Vercel'],
    url: 'https://docu-mind-ai-one.vercel.app'
  },
  {
    name: 'ShopGenius AI',
    desc: 'E-commerce tích hợp AI triển khai production trên Netlify.',
    stack: ['TypeScript', 'AI', 'E-commerce', 'Netlify'],
    url: 'https://shopgenius-ai.netlify.app'
  },
  {
    name: 'Flutter Task Planner App',
    desc: 'App di động quản lý lịch/công việc Android & iOS kèm backend API.',
    stack: ['Flutter', 'Dart', 'TypeScript', 'REST API', 'Vercel'],
    url: 'https://github.com/DYBInh2k5/Task-Planner-Mobile-App'
  },
  {
    name: 'Vittel AI RACE 2026 (3 Challenges)',
    desc: 'BTS Digital Twin (Novel View Synthesis), Ontological Reasoning in Medical KR, LLM Inference Optimization.',
    stack: ['Python', 'Deep Learning', 'LLM', 'Computer Vision', 'Knowledge Graph'],
    url: 'https://github.com/DYBInh2k5/BTS-Digital-Twin'
  },
  {
    name: 'PHP Project Management & WooCommerce Shop',
    desc: 'Hệ thống quản lý dự án PHP/MySQL và shop WordPress WooCommerce.',
    stack: ['PHP', 'MySQL', 'WordPress', 'WooCommerce'],
    url: 'https://github.com/DYBInh2k5/Project-Management-System'
  }
];

export const projectExplorerPlugin = {
  name: 'project-explorer',
  version: '2.0.0',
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
        reply: `Không tìm thấy dự án nào dùng \`${filter}\`. Thử \`/projects python\`, \`/projects react\`, \`/projects flutter\`, hoặc \`/projects\`.`
      };
    }

    const lines = [
      `### 🚀 Dự án nổi bật${filter && !query.toLowerCase().includes('du an dung') ? ` (lọc: ${filter})` : ''}`,
      ...matched.map(p => `- **[${p.name}](${p.url})**: ${p.desc}\n  - *Tech:* ${p.stack.map(s => `\`${s}\``).join(' ')}`)
    ];

    return { overrideReply: true, reply: lines.join('\n') };
  }
};
