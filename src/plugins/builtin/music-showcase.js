import { normalizeText } from '../../core/vietnamese.js';

export const musicShowcasePlugin = {
  name: 'music-showcase',
  version: '1.0.0',
  description: 'Hiển thị thông tin sản xuất âm nhạc, DAWs, thể loại & kênh YouTube (/music)',
  priority: 35,
  triggers: ['/music', 'nghe nhac', 'beat'],

  match(query) {
    const cmd = query.trim().toLowerCase();
    const norm = normalizeText(query);
    return cmd === '/music' || norm === 'san xuat am nhac';
  },

  async execute() {
    return {
      overrideReply: true,
      reply: [
        '### 🎵 Music Production — coDY',
        '- **Thành tựu:** 3 album nhạc điện tử · Thư viện 500+ custom beats · YouTube [@duybinh4741](https://www.youtube.com/@duybinh4741) (10K+ subscribers)',
        '- **DAWs:** FL Studio, Ableton Live, Logic Pro X, Pro Tools, Cubase',
        '- **Plugins & Mixing:** Serum, Massive X, Omnisphere, iZotope Ozone, FabFilter, Waves',
        '- **Thể loại:** Hip-hop, EDM, Pop, Lo-fi, Trap, Electronic Music',
        '- **Phân phối:** Spotify, Apple Music, YouTube'
      ].join('\n')
    };
  }
};
