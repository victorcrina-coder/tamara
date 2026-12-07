import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const port = Number(process.env.PORT || 3000);
const siteRoot = process.env.SITE_ROOT || '/var/www/reabilitarebelicci';
const siteOrigin = process.env.SITE_ORIGIN || 'https://reabilitarebelicci.md';
const airtableToken = process.env.AIRTABLE_TOKEN;
const baseId = 'appLQrePYdUFWLDpT';
const tableId = 'tblaPATrlqb5HRtX2';
const services = JSON.parse(readFileSync(join(siteRoot, 'services.json'), 'utf8'));
const pricing = JSON.parse(readFileSync(join(siteRoot, 'pricing.json'), 'utf8'));
const slots = [
  'Dimineața · 09:00–12:00', 'La prânz · 12:00–15:00', 'După-amiaza · 15:00–18:00',
  'Утром · 09:00–12:00', 'Днём · 12:00–15:00', 'После обеда · 15:00–18:00',
];

function send(res, status, data, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(data === null ? '' : JSON.stringify(data));
}

function chisinauToday() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Chisinau' }).format(new Date());
}

const server = createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/healthz') return send(res, 200, { ok: true });
  if (req.url !== '/api/bookings') return send(res, 404, { error: 'Not found.' });

  const origin = req.headers.origin;
  if (!origin || origin !== siteOrigin) return send(res, 403, { error: 'Solicitare nepermisă.' });
  if (req.method === 'OPTIONS') return send(res, 204, null, {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  });
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed.' }, { Allow: 'POST, OPTIONS' });
  if (!req.headers['content-type']?.includes('application/json')) return send(res, 415, { error: 'Format invalid.' });

  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 4096) return send(res, 413, { error: 'Solicitare prea mare.' });
  }

  let body;
  try { body = JSON.parse(raw); } catch { return send(res, 400, { error: 'Date invalide.' }); }
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const index = Number(body.service);
  const category = pricing.categories.find(c => c.id === body.category);
  const validDate = typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date) && body.date >= chisinauToday();
  const validSession = index === 0 || (category && ['30', '45', '60'].includes(String(body.duration)));
  if (name.length < 2 || name.length > 120 || !/^\+?[\d\s().-]{7,30}$/.test(phone) ||
      !Number.isInteger(index) || index < 0 || index >= services.length || !validDate ||
      !slots.includes(body.time) || !validSession) {
    return send(res, 400, { error: 'Verifică numele, numărul mobil și preferințele selectate.' });
  }
  if (!airtableToken) return send(res, 503, { error: 'Programările sunt temporar indisponibile. Sună la 068 656 170.' });

  const amount = index === 0 ? pricing.consultation.price : category.rates[String(body.duration)];
  const fields = {
    'Nume & Prenume': name,
    'Numarul Mobil': phone,
    'Data Preferata': `${body.date}T12:00:00.000Z`,
    'Interval preferat': body.time,
    'Status': 'Ne-confirmat',
    'Serviciu': services[index][0],
  };
  if (amount !== null && amount !== undefined) fields['Suma (MDL)'] = amount;

  try {
    const response = await fetch(`https://api.airtable.com/v0/${baseId}/${tableId}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${airtableToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return send(res, 502, { error: 'Solicitarea nu a putut fi salvată. Sună la 068 656 170.' });
    const saved = await response.json();
    if (!saved.id) return send(res, 502, { error: 'Salvarea nu a fost confirmată. Sună la 068 656 170.' });
    return send(res, 200, { ok: true });
  } catch {
    return send(res, 503, { error: 'Nu am putut verifica salvarea. Contactează cabinetul la 068 656 170 înainte de a retrimite.' });
  }
});

server.listen(port, '127.0.0.1', () => console.log(`Booking API listening on 127.0.0.1:${port}`));
