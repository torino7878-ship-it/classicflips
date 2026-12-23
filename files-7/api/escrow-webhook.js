// Escrow.com posts deal updates here. The message is never trusted: the deal is looked up again at Escrow.com.
const E = require('./_escrow');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!E.enabled() || E.missing().length) return res.status(404).end();
  if (req.method !== 'POST') return res.status(405).end();
  if (!E.same(String((req.query && req.query.t) || ''), E.hookToken())) return res.status(401).end();
  let b; try { b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch (e) { b = null; }
  const id = String((b && b.transaction_id) || '');
  if (!/^\d{1,15}$/.test(id)) return res.status(200).json({ ignored: true });
  try {
    const d = E.summary(await E.call('GET', '/transaction/' + id));
    // No emails in the log.
    console.log('escrow-update', JSON.stringify({ id: d.id, event: String(b.event || '').slice(0, 40), agreed: d.parties.map(p => p.role + ':' + p.agreed), items: d.items.map(i => ({ type: i.type, paid: i.paid, status: i.status })) }));
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('escrow-update failed', id, e.status || '', e.message);
    return res.status(e.status === 404 || e.status === 403 ? 200 : 502).json({ ok: false });
  }
};
