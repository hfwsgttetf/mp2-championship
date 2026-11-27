// Reads a gradebook screenshot with the Anthropic API and returns {courses:[{name,percent}]}.
const KEY = process.env.ANTHROPIC_API_KEY;
const MODEL = process.env.SCAN_MODEL || 'claude-sonnet-5-5';

const PROMPT = `You are reading a screenshot of a high-school gradebook (GradeScout or the Genesis parent portal).
Extract every course row you can see.
Reply with ONLY a JSON object and nothing else - no prose, no markdown fence:
{"courses":[{"name":"COURSE NAME","percent":91.0}]}
Rules:
- "percent" is the number shown for that course, or null if the row says "No Grades" or shows no number.
- Copy the course name exactly as displayed, keeping suffixes like -1, -2, H, -H, AP.
- If the screenshot shows several marking-period columns, use the MP2 column only.
- Include every course row in display order. If you can read a student name, add "person":"NAME" at the top level.`;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  // the page calls GET on load to find out whether scanning is switched on
  if (req.method === 'GET') return res.status(200).json({ ready: Boolean(KEY), model: KEY ? MODEL : null });
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'method not allowed' });
  }
  if (!KEY) return res.status(501).json({ error: 'ANTHROPIC_API_KEY is not set on this deployment' });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const image = body && body.image;
    if (!image) return res.status(400).json({ error: 'expected {image: "<base64>"}' });
    if (image.length > 7000000) return res.status(413).json({ error: 'image too large' });

    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 1500,
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: body.mediaType || 'image/jpeg', data: image } },
            { type: 'text', text: PROMPT },
          ],
        }],
      }),
    });

    const out = await r.json();
    if (!r.ok) return res.status(r.status).json({ error: (out && out.error && out.error.message) || 'api error' });

    const text = (out.content || []).filter(b => b.type === 'text').map(b => b.text).join('').trim();
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return res.status(502).json({ error: 'could not read any courses from that image' });

    const parsed = JSON.parse(match[0]);
    if (!Array.isArray(parsed.courses)) return res.status(502).json({ error: 'no course rows found' });
    return res.status(200).json(parsed);
  } catch (err) {
    return res.status(500).json({ error: String((err && err.message) || err) });
  }
}
