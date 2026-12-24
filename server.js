// Clinic chatbot demo. Needs Node 18+. No packages to install.
const http = require('http'), fs = require('fs'), path = require('path');
const PORT = process.env.PORT || 3000;
const KEY = process.env.ANTHROPIC_API_KEY;               // optional: without it, demo mode is used
const MODEL = process.env.MODEL || 'claude-haiku-5-5';
const faqs = JSON.parse(fs.readFileSync(process.env.FAQ_FILE || path.join(__dirname, 'faqs.json'), 'utf8'));
const LEADS = process.env.LEADS_FILE || path.join(__dirname, 'leads.jsonl');
const UNKNOWN = "I don't have that information. Leave your name and number and the clinic will call you back.";
const STOP = new Set('a an the is are do does you your i my me we our what how can to of in on for and or it this that have with'.split(' '));
const words = s => (s.toLowerCase().match(/[a-z0-9-]+/g) || []).filter(w => !STOP.has(w));

// Demo mode: pick the FAQ whose words best match the question. Rare words count for more than common ones.
// Price words alone are not enough: "price of a root canal" must not return the price of something else.
const PRICE = new Set('much price prices cost costs fee fees charge charges rate rates'.split(' '));
const faqWords = faqs.map(f => new Set([...words(f.q), ...words(f.k)]));
function matchFaq(text) {
  const asked = [...new Set(words(text))], topicAsked = asked.some(w => !PRICE.has(w));
  let best = null, top = 0;
  faqWords.forEach((have, i) => {
    const hit = asked.filter(w => have.has(w));
    if (topicAsked && hit.every(w => PRICE.has(w))) return;
    const score = hit.reduce((n, w) => n + 1 / faqWords.filter(s => s.has(w)).length, 0);
    if (score > top) { top = score; best = faqs[i]; }
  });
  return best;
}

async function askClaude(messages) {
  const system = 'You are the front-desk assistant of a dental clinic. Answer ONLY from the FAQs below, in the ' +
    "visitor's language, in at most 3 sentences. Never give medical advice, diagnoses or medicine doses. For severe pain, " +
    'swelling or bleeding, tell them to call the clinic or go to an emergency department. If the FAQs do not hold the ' +
    'answer, reply with exactly: UNKNOWN\n\nFAQs:\n' + faqs.map(f => `Q: ${f.q}\nA: ${f.a}`).join('\n\n');
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST', signal: AbortSignal.timeout(20000),
    headers: { 'content-type': 'application/json', 'x-api-key': KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: MODEL, max_tokens: 300, system, messages })
  });
  if (!r.ok) throw new Error('Claude API error ' + r.status);
  return (await r.json()).content.filter(b => b.type === 'text').map(b => b.text).join('').trim();
}

// At most 20 requests a minute per visitor, so nobody can run up the AI bill.
const hits = new Map();
setInterval(() => hits.clear(), 60000).unref();
const limited = ip => { const n = (hits.get(ip) || 0) + 1; hits.set(ip, n); return n > 20; };

const send = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
const readBody = req => new Promise((ok, bad) => {
  let s = ''; req.on('data', c => { s += c; if (s.length > 20000) { bad(new Error('too big')); req.destroy(); } });
  req.on('end', () => { try { const b = JSON.parse(s); b && typeof b === 'object' ? ok(b) : bad(new Error('bad')); } catch (e) { bad(e); } });
});

http.createServer(async (req, res) => {
  if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(fs.readFileSync(path.join(__dirname, 'public', 'index.html')));
  }
  if (req.method !== 'POST') return send(res, 404, { error: 'Not found' });
  if (limited(req.socket.remoteAddress)) return send(res, 429, { error: 'Too many messages. Please wait a minute.' });
  let body; try { body = await readBody(req); } catch { return send(res, 400, { error: 'Bad request' }); }

  if (req.url === '/api/chat') {
    const msgs = (Array.isArray(body.messages) ? body.messages : []).slice(-9)
      .filter(m => m && ['user', 'assistant'].includes(m.role) && typeof m.content === 'string' && m.content.trim())
      .map(m => ({ role: m.role, content: m.content.slice(0, 500) }));
    while (msgs.length && msgs[0].role !== 'user') msgs.shift();
    if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return send(res, 400, { error: 'Please type a question.' });
    if (KEY) {
      try {
        const a = await askClaude(msgs);
        return a && !a.startsWith('UNKNOWN') ? send(res, 200, { answer: a, askLead: false }) : send(res, 200, { answer: UNKNOWN, askLead: true });
      } catch (e) { console.error(e.message); }          // fall back to demo mode
    }
    const f = matchFaq(msgs[msgs.length - 1].content);
    return send(res, 200, f ? { answer: f.a, askLead: false } : { answer: UNKNOWN, askLead: true });
  }
  if (req.url === '/api/lead') {
    const name = String(body.name || '').trim().slice(0, 80), phone = String(body.phone || '').trim();
    if (!name || !/^\+?[\d\s-]{7,20}$/.test(phone)) return send(res, 400, { error: 'Please enter a name and a valid phone number.' });
    fs.appendFileSync(LEADS, JSON.stringify({ name, phone, at: new Date().toISOString() }) + '\n');
    return send(res, 200, { ok: true });
  }
  send(res, 404, { error: 'Not found' });
}).listen(PORT, () => console.log(`Open http://localhost:${PORT}  (${KEY ? 'Claude: ' + MODEL : 'demo mode, no API key'})`));
