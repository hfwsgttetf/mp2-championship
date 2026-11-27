// Shared leaderboard state.
// Storage: Upstash Redis REST if configured, otherwise in-memory (resets on cold start).
const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOK = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const KEY = process.env.BOARD_KEY || 'mp2:board';
const WRITE_TOKEN = process.env.WRITE_TOKEN || '';

let memory = null; // fallback when no Redis is configured

async function redis(path, init) {
  const r = await fetch(`${URL_}/${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${TOK}`, ...(init && init.headers) },
  });
  if (!r.ok) throw new Error(`redis ${r.status}`);
  return r.json();
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const configured = Boolean(URL_ && TOK);

  try {
    if (req.method === 'GET') {
      let players = null;
      if (configured) {
        const out = await redis(`get/${encodeURIComponent(KEY)}`);
        if (out && out.result) players = JSON.parse(out.result).players;
      } else if (memory) {
        players = memory.players;
      }
      return res.status(200).json({
        players: players || [],
        store: configured ? 'redis' : 'memory',
      });
    }

    if (req.method === 'POST') {
      if (WRITE_TOKEN && req.headers['x-write-token'] !== WRITE_TOKEN) {
        return res.status(401).json({ error: 'bad write token' });
      }
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      if (!body || !Array.isArray(body.players)) {
        return res.status(400).json({ error: 'expected {players:[...]}' });
      }
      // guard against a runaway payload
      const doc = JSON.stringify({ players: body.players });
      if (doc.length > 400000) return res.status(413).json({ error: 'board too large' });

      if (configured) {
        await redis(`set/${encodeURIComponent(KEY)}`, { method: 'POST', body: doc });
      } else {
        memory = JSON.parse(doc);
      }
      return res.status(200).json({ ok: true, store: configured ? 'redis' : 'memory' });
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'method not allowed' });
  } catch (err) {
    return res.status(500).json({ error: String((err && err.message) || err) });
  }
}
