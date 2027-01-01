/**
 * Zero-dependency Neon Serverless Postgres HTTP SQL client.
 * Falls back gracefully to no-op when DATABASE_URL is not configured.
 */

export class NeonDatabase {
  constructor(connectionString) {
    this.connectionString = (connectionString || process.env.DATABASE_URL || '').trim();
    this.endpoint = this._resolveEndpoint(this.connectionString);
  }

  _resolveEndpoint(connStr) {
    if (!connStr) return '';
    try {
      const url = new URL(connStr);
      return `https://${url.hostname}/sql`;
    } catch {
      return '';
    }
  }

  isConfigured() {
    return Boolean(this.connectionString && this.endpoint);
  }

  async query(sql, params = []) {
    if (!this.isConfigured()) return null;
    try {
      const res = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Neon-Connection-String': this.connectionString
        },
        body: JSON.stringify({ query: sql, params })
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  async saveMessage({ sessionId, role, content, mode = '', confidence = 0 }) {
    return this.query(
      'INSERT INTO chat_messages (session_id, role, content, mode, confidence) VALUES ($1, $2, $3, $4, $5)',
      [sessionId, role, content, mode, confidence]
    );
  }

  async saveFeedback(vote) {
    return this.query('INSERT INTO chat_feedback (vote) VALUES ($1)', [vote]);
  }

  async saveLead({ name, email, company = '', role = '', message }) {
    return this.query(
      'INSERT INTO leads (name, email, company, role, message) VALUES ($1, $2, $3, $4, $5) RETURNING id, created_at',
      [name, email, company, role, message]
    );
  }

  async getLeads(limit = 50) {
    const res = await this.query(
      'SELECT id, name, email, company, role, message, created_at FROM leads ORDER BY created_at DESC LIMIT $1',
      [limit]
    );
    return res?.rows || [];
  }

  async getAnalytics() {
    if (!this.isConfigured()) return null;
    const [msgRes, fbRes, leadRes] = await Promise.all([
      this.query('SELECT COUNT(*)::int AS total FROM chat_messages'),
      this.query("SELECT COUNT(*) FILTER (WHERE vote = 'up')::int AS up, COUNT(*) FILTER (WHERE vote = 'down')::int AS down FROM chat_feedback"),
      this.query('SELECT COUNT(*)::int AS total FROM leads')
    ]);
    return {
      totalMessages: msgRes?.rows?.[0]?.total ?? 0,
      feedback: fbRes?.rows?.[0] || { up: 0, down: 0 },
      totalLeads: leadRes?.rows?.[0]?.total ?? 0
    };
  }
}
