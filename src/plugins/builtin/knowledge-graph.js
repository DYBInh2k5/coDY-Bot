import { normalizeText } from '../../core/vietnamese.js';

const GRAPH_RELATIONS = [
  { node: 'Python', type: 'skill', related: ['AI Content Generator Pro', 'AI Video Script Studio', 'FastAPI', 'PyTorch', 'TensorFlow'] },
  { node: 'TypeScript', type: 'skill', related: ['Social Growth Suite', 'E-commerce Analytics Pro', 'Next.js 14', 'NestJS', 'React'] },
  { node: 'AI/ML', type: 'domain', related: ['Google Gemini', 'OpenAI GPT-4', 'Claude', 'LangChain', 'YOLO', 'Coursera AI/ML'] },
  { node: 'Cloud & DevOps', type: 'domain', related: ['AWS Solutions Architect', 'GCP Cloud Architect', 'Azure AZ-900', 'Docker', 'Kubernetes'] },
  { node: 'Music Production', type: 'domain', related: ['FL Studio', 'Ableton Live', 'YouTube @duybinh4741', '3 Electronic Albums', '500+ Beats'] },
  { node: 'Tech Law', type: 'goal', related: ['Cử nhân Luật', 'Luật Kinh doanh', 'Luật Quốc tế', 'Tư vấn pháp lý Tech'] }
];

export const knowledgeGraphPlugin = {
  name: 'knowledge-graph',
  version: '1.0.0',
  description: 'Khám phá mạng lưới liên kết Kỹ năng ↔ Dự án ↔ Chứng chỉ (/graph [chủ đề])',
  priority: 22,
  triggers: ['/graph', 'lien ket kien thuc', 'graph'],

  match(query) {
    const q = query.trim().toLowerCase();
    const norm = normalizeText(query);
    return q.startsWith('/graph') || norm.includes('knowledge graph');
  },

  async execute(query) {
    const filter = query.replace(/^\/graph\s*/i, '').trim().toLowerCase();
    const matched = filter
      ? GRAPH_RELATIONS.filter(g =>
          g.node.toLowerCase().includes(filter) ||
          g.related.some(r => r.toLowerCase().includes(filter))
        )
      : GRAPH_RELATIONS;

    if (!matched.length) {
      return {
        overrideReply: true,
        reply: `Không tìm thấy node \`${filter}\` trong Knowledge Graph. Thử \`/graph python\`, \`/graph ai\`, \`/graph cloud\`, hoặc \`/graph\`.`
      };
    }

    const lines = [
      `### 🕸️ Knowledge Graph${filter ? ` (${filter})` : ' — Võ Duy Bình'}`,
      ...matched.map(g => `- **${g.node}** *(${g.type})* ➔ ${g.related.map(r => `\`${r}\``).join(' · ')}`)
    ];

    return { overrideReply: true, reply: lines.join('\n') };
  }
};
