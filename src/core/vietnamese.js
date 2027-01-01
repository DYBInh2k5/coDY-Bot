/**
 * Vietnamese & Tech-aware text normalization, tokenization, and query expansion.
 */

const STOPWORDS = new Set([
  'là', 'và', 'của', 'có', 'được', 'trong', 'cho', 'với', 'này', 'đó', 'những',
  'các', 'một', 'như', 'về', 'để', 'từ', 'khi', 'đã', 'đang', 'sẽ', 'không',
  'thì', 'mà', 'nên', 'vì', 'tại', 'bởi', 'nào', 'gì', 'ai', 'đâu', 'sao',
  'thế', 'bao', 'nhiêu', 'bạn', 'tôi', 'mình', 'hãy', 'cho', 'biết', 'hỏi',
  'the', 'is', 'are', 'a', 'an', 'of', 'to', 'in', 'for', 'on', 'with', 'and',
  'or', 'about', 'what', 'who', 'where', 'how', 'can', 'you', 'tell', 'me'
]);

const SYNONYM_MAP = {
  'skill': ['ky nang', 'chuyen mon', 'tech stack'],
  'skills': ['ky nang', 'chuyen mon', 'tech stack'],
  'ky nang': ['skill', 'chuyen mon', 'cong nghe', 'framework'],
  'cong nghe': ['ky nang', 'tech', 'framework', 'ngon ngu lap trinh'],
  'project': ['du an', 'san pham'],
  'projects': ['du an', 'san pham'],
  'du an': ['project', 'san pham', 'noi bat'],
  'contact': ['lien he', 'email', 'facebook', 'linkedin', 'github'],
  'lien he': ['contact', 'email', 'github', 'linkedin', 'facebook', 'beacons'],
  'lien lac': ['lien he', 'contact', 'email'],
  'mail': ['email', 'lien he'],
  'cert': ['chung chi', 'bang cap'],
  'certificate': ['chung chi', 'bang cap'],
  'chung chi': ['cert', 'bang cap', 'ielts', 'toeic', 'aws', 'mos'],
  'hoc van': ['truong', 'dai hoc', 'hoa sen', 'sinh vien'],
  'truong': ['dai hoc', 'hoa sen', 'hoc van'],
  'tuoi': ['ngay sinh', 'sinh nam', '2005'],
  'sinh nam': ['ngay sinh', 'tuoi', '2005'],
  'nhac': ['am nhac', 'music', 'producer', 'beat', 'fl studio'],
  'am nhac': ['music', 'producer', 'beat', 'spotify'],
  'music': ['am nhac', 'producer', 'beat', 'youtube'],
  'tiktok': ['social media', 'kenh', 'dynamic2705', 'ssbiiiiiiiii', 'whyssb0'],
  'youtube': ['social media', 'duybinh4741', 'am nhac'],
  'luat': ['muc tieu', 'tech law', 'cu nhan luat'],
  'tinh nguyen': ['cong dong', 'mua he xanh', 'hien mau'],
  'kinh nghiem': ['lam viec', 'experience', 'freelance', 'intern'],
  'giai thuong': ['thanh tich', 'hackathon', 'award'],
  'so thich': ['dam me', 'ronaldo', 'wwe', 'healthy']
};

export function removeAccents(str = '') {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export function normalizeText(str = '') {
  return removeAccents(str)
    .toLowerCase()
    .replace(/[^\w\s@.+/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenize(str = '', { removeStop = true, includeBigrams = false } = {}) {
  const norm = normalizeText(str);
  const rawTokens = norm.match(/[@a-z0-9][a-z0-9.+_-]*/g) || [];
  const tokens = rawTokens.filter(t => !removeStop || !STOPWORDS.has(t));

  if (!includeBigrams || tokens.length < 2) {
    return tokens;
  }

  const bigrams = [];
  for (let i = 0; i < tokens.length - 1; i++) {
    bigrams.push(`${tokens[i]}_${tokens[i + 1]}`);
  }
  return [...tokens, ...bigrams];
}

export function expandQuery(query = '') {
  const norm = normalizeText(query);
  const extra = [];

  for (const [key, expansions] of Object.entries(SYNONYM_MAP)) {
    if (norm.includes(key)) {
      extra.push(...expansions);
    }
  }

  return extra.length ? `${query} ${extra.join(' ')}` : query;
}
