import { normalizeText } from '../../core/vietnamese.js';

const GRAPH_RELATIONS = [
  { node: 'PM & BA/PO', type: 'role', related: ['Reputyze Asia (Menas Group)', 'CRM / HRM / ERP / POS / SaaS', 'BRD / PRD / SRS', 'MoSCoW / RICE', 'Agile / Scrum', 'UAT & Go-live'] },
  { node: 'Python & AI', type: 'skill', related: ['Vittel AI RACE 2026', 'BTS Digital Twin', 'Medical Knowledge Graph', 'LLM Inference Optimization', 'Prompt Firewall', 'E-UREKA 28'] },
  { node: 'Full-Stack TS/JS', type: 'skill', related: ['HTQLLH (React/Node/PostgreSQL/VietQR)', 'DocuMind AI (Next.js 14/RAG)', 'ShopGenius AI', 'Music Player Pro v2'] },
  { node: 'Mobile & Automation', type: 'domain', related: ['Flutter Task Planner (Inkdev)', 'ViewfinderMedia (n8n pipelines)', 'Cursor & Copilot', 'Speech-to-Text'] },
  { node: 'Data & Support', type: 'domain', related: ['FBNC Data Analyst', 'Excel Pivot/VLOOKUP/SUMIFS', 'SQL Analytics', 'IT Helpdesk (SLA, LAN/WAN)', 'MOS'] }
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
