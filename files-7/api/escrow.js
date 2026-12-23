// Private test desk endpoint: create a deal, check a deal, connect the webhook.
const E = require('./_escrow');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!E.enabled()) return res.status(404).json({ error: 'Not available.' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only.' });
  const miss = E.missing();
  if (miss.length) return res.status(503).json({ error: 'Still needed in Vercel: ' + miss.join(', ') + '. Add them, then redeploy this preview.' });
  let b; try { b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch (e) { b = null; }
  if (!b || typeof b !== 'object') return res.status(400).json({ error: 'Bad request.' });
  if (!E.codeOk(b.code)) { await new Promise(r => setTimeout(r, 800)); return res.status(401).json({ error: 'Wrong desk code.' }); }
  try {
    if (b.action === 'create') return res.status(200).json({ deal: E.summary(await E.call('POST', '/transaction', E.buildTransaction(b))) });
    if (b.action === 'status') {
      if (!/^\d{1,15}$/.test(String(b.id || ''))) return res.status(400).json({ error: 'Enter the deal number.' });
      return res.status(200).json({ deal: E.summary(await E.call('GET', '/transaction/' + b.id)) });
    }
    if (b.action === 'webhook') {
      const host = process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL;
      const url = 'https://' + host + '/api/escrow-webhook?t=' + E.hookToken();
      const have = await E.call('GET', '/customer/me/webhook');
      if ((have.webhooks || []).some(w => w.url === url)) return res.status(200).json({ message: 'Already connected.' });
      await E.call('POST', '/customer/me/webhook', { url });
      return res.status(200).json({ message: 'Connected. Escrow.com will now send deal updates here.' });
    }
    return res.status(400).json({ error: 'Unknown action.' });
  } catch (e) {
    if (e.input) return res.status(400).json({ error: e.message });
    console.error('escrow', b.action, e.status || '', e.message, JSON.stringify(e.detail || {}));
    if (e.status === 401 || e.status === 403) return res.status(502).json({ error: 'Escrow.com rejected the login or access. Check ESCROW_EMAIL and ESCROW_API_KEY are from the Sandbox account.', detail: e.detail });
    // A timed-out create may still have gone through, so never suggest a blind retry.
    if (!e.status) return res.status(504).json({ error: 'No answer from Escrow.com.' + (b.action === 'create' ? ' The deal may still have been created: check your Sandbox account before trying again.' : ' Try again in a minute.') });
    return res.status(502).json({ error: e.message, detail: e.detail });
  }
};
