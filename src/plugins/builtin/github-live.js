import { normalizeText } from '../../core/vietnamese.js';

let cachedGithub = null;
let cachedAt = 0;
const CACHE_TTL_MS = 5 * 60 * 1000;

export const githubLivePlugin = {
  name: 'github-live',
  version: '1.0.0',
  description: 'Truy vấn thông tin GitHub trực tiếp của DYBInh2k5 (repos, followers, bio)',
  priority: 30,
  triggers: ['github', 'repo', 'repository', 'ma nguon'],

  match(query) {
    const norm = normalizeText(query);
    return norm.includes('github') || norm.includes('repo');
  },

  async execute() {
    const now = Date.now();
    if (!cachedGithub || now - cachedAt > CACHE_TTL_MS) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        const [userRes, reposRes] = await Promise.all([
          fetch('https://api.github.com/users/DYBInh2k5', {
            headers: { 'User-Agent': 'coDY-Bot/2.0' },
            signal: controller.signal
          }),
          fetch('https://api.github.com/users/DYBInh2k5/repos?sort=updated&per_page=5', {
            headers: { 'User-Agent': 'coDY-Bot/2.0' },
            signal: controller.signal
          })
        ]);
        clearTimeout(timer);

        if (userRes.ok) {
          const user = await userRes.json();
          const repos = reposRes.ok ? await reposRes.json() : [];
          cachedGithub = {
            login: user.login,
            publicRepos: user.public_repos,
            followers: user.followers,
            following: user.following,
            url: user.html_url,
            topRepos: Array.isArray(repos)
              ? repos.slice(0, 5).map(r => `- [${r.name}](${r.html_url})${r.language ? ` (${r.language})` : ''} — ⭐ ${r.stargazers_count}`)
              : []
          };
          cachedAt = now;
        }
      } catch {
        // Offline or rate-limited: silently let RAG handle it
        return null;
      }
    }

    if (!cachedGithub) return null;

    const summary = [
      `### 🐙 GitHub Live: @${cachedGithub.login}`,
      `- **Trang cá nhân:** [${cachedGithub.url}](${cachedGithub.url})`,
      `- **Public Repositories:** ${cachedGithub.publicRepos} · **Followers:** ${cachedGithub.followers}`,
      cachedGithub.topRepos.length ? '\n**Repos cập nhật gần đây:**\n' + cachedGithub.topRepos.join('\n') : ''
    ].filter(Boolean).join('\n');

    return {
      context: summary,
      reply: summary,
      overrideReply: false
    };
  }
};
