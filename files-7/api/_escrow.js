// Shared Escrow.com helpers. SANDBOX ONLY: the address below is the test system, so no real money can move.
const crypto = require('crypto');
const BASE = 'https://api.escrow-sandbox.com/2017-09-01';

const env = k => (process.env[k] || '').trim();
const missing = () => ['ESCROW_EMAIL', 'ESCROW_API_KEY', 'ESCROW_DESK_CODE'].filter(k => !env(k));
// Never runs on the live site, even if this branch is merged by accident.
const enabled = () => process.env.VERCEL_ENV !== 'production';

const sha = s => crypto.createHash('sha256').update(String(s)).digest();
const same = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));
const codeOk = c => !!env('ESCROW_DESK_CODE') && typeof c === 'string' && same(c, env('ESCROW_DESK_CODE'));
const hookToken = () => crypto.createHmac('sha256', env('ESCROW_DESK_CODE')).update('escrow-webhook').digest('hex').slice(0, 32);

async function call(method, path, body) {
  const r = await fetch(BASE + path, {
    method,
    headers: {
      Authorization: 'Basic ' + Buffer.from(env('ESCROW_EMAIL') + ':' + env('ESCROW_API_KEY')).toString('base64'),
      'Content-Type': 'application/json'
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(9000)
  });
  const text = await r.text();
  let data; try { data = JSON.parse(text); } catch (e) { data = { message: text.slice(0, 300) }; }
  if (!r.ok) { const e = new Error('Escrow.com said no (' + r.status + ')'); e.status = r.status; e.detail = data; throw e; }
  return data;
}

const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const bad = m => { const e = new Error(m); e.status = 400; e.input = true; return e; };

function buildTransaction(b) {
  const buyer = str(b.buyer, 200).toLowerCase(), seller = str(b.seller, 200).toLowerCase(), me = env('ESCROW_EMAIL').toLowerCase();
  if (!EMAIL.test(buyer)) throw bad('Enter a valid buyer email.');
  if (!EMAIL.test(seller)) throw bad('Enter a valid seller email.');
  if (buyer === seller || buyer === me || seller === me) throw bad('Buyer, seller and your own Escrow.com account must be three different emails.');
  const cents = Math.round(Number(b.price) * 100);
  if (!Number.isFinite(cents) || cents < 10000 || cents > 1000000000) throw bad('Enter a price between US$100 and US$10,000,000.');
  const rate = Number(b.rate);
  if (![0, 2.5, 4].includes(rate)) throw bad('Commission must be 0%, 2.5% or 4%.');
  const days = Number(b.days);
  if (!Number.isInteger(days) || days < 1 || days > 30) throw bad('Inspection period must be 1 to 30 days.');
  const car = str(b.car, 120); if (!car) throw bad('Enter the car name.');

  // Escrow.com's own fee, split 50/50. Their rules: if set on one item it must be set on all.
  const fees = () => [{ type: 'escrow', payer_customer: buyer, split: 0.5 }, { type: 'escrow', payer_customer: seller, split: 0.5 }];
  const extra = {};
  if (str(b.vin, 40)) extra.vin = str(b.vin, 40);
  if (str(b.odometer, 20)) extra.odometer = str(b.odometer, 20);
  const year = parseInt(b.year, 10); if (year >= 1885 && year <= 2100) extra.year = year;
  if (str(b.make, 40)) extra.make = str(b.make, 40);
  if (str(b.model, 80)) extra.model = str(b.model, 80);

  const period = days * 86400;
  const items = [{
    title: car, description: 'Collector car: ' + car, type: 'motor_vehicle', quantity: 1, inspection_period: period,
    extra_attributes: extra,
    schedule: [{ amount: cents / 100, payer_customer: buyer, beneficiary_customer: seller }], fees: fees()
  }];
  const parties = [{ role: 'buyer', customer: buyer }, { role: 'seller', customer: seller }];
  const commission = Math.round(cents * rate / 100);
  if (commission > 0) {
    parties.push({ role: 'broker', customer: 'me' });
    items.push({
      title: 'Classic Flips commission', description: rate + '% commission, paid by the seller', type: 'broker_fee', quantity: 1, inspection_period: period,
      schedule: [{ amount: commission / 100, payer_customer: seller, beneficiary_customer: 'me' }], fees: fees()
    });
  }
  return { parties, currency: 'usd', description: 'Classic Flips: ' + car, items };
}

function summary(t) {
  return {
    id: t.id, description: t.description, currency: t.currency,
    parties: (t.parties || []).map(p => ({ role: p.role, customer: p.customer, agreed: !!p.agreed })),
    items: (t.items || []).map(i => ({
      title: i.title, type: i.type, status: i.status || {},
      amount: (i.schedule || []).reduce((s, x) => s + Number(x.amount || 0), 0),
      paid: !!(i.schedule || []).length && i.schedule.every(x => x.status && x.status.secured),
      fees: (i.fees || []).map(f => ({ type: f.type, amount: f.amount, payer: f.payer_customer }))
    }))
  };
}

module.exports = { env, missing, enabled, codeOk, hookToken, same, call, buildTransaction, summary };
