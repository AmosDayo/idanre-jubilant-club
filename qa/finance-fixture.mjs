import http from 'node:http';
import { createHmac, randomBytes } from 'node:crypto';

const personId = '20000000-0000-4000-8000-000000000001';
const now = new Date();
const day = now.toISOString().slice(0, 10);
const period = day.slice(0, 7) + '-01';
const person = {
  id: personId, email: 'finance-qa@example.test', aud: 'authenticated',
  role: 'authenticated', app_metadata: { provider: 'email' },
  user_metadata: {}, created_at: now.toISOString(), factors: [],
};
const profile = {
  id: personId, full_name: 'Finance QA member', role: 'member',
  membership_status: 'Active', club_position: 'Financial Secretary',
};
const dbKey = randomBytes(32);
const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
const payload = Buffer.from(JSON.stringify({
  sub: personId, aud: 'authenticated', aal: 'aal1', role: 'authenticated',
  iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600,
})).toString('base64url');
const unsigned = header + '.' + payload;
const token = unsigned + '.' + createHmac('sha256', dbKey).update(unsigned).digest('base64url');
const events = [
  ...Array.from({length: 42}, (_, index) => ({ seq: 200 + index, kind: index % 2 === 0 ? 'Income' : 'Expense', amount: 100, note: 'Synthetic pagination record ' + index, member: null })),
  { seq: 100, kind: 'Income', amount: 25000, note: 'Community programme fundraising receipt with a representative long description', member: null },
  { seq: 101, kind: 'Dues', amount: 5000, note: 'Monthly membership dues for the layout test fixture', member: personId },
  { seq: 102, kind: 'Investment', amount: 4000, note: 'Fixed deposit for the community programme', member: null, maturity: '2027-06-01', rate: 9 },
].map(e => ({ day, created_at: now.toISOString(), author: 'Finance QA member', person: e.member ? profile.full_name : null, period: e.member ? period : null, target: null, rate: null, maturity: null, ...e }));

http.createServer(async (request, response) => {
  const url = new URL(request.url, 'http://127.0.0.1');
  const prefix = (code, data, extra = {}) => {
    response.writeHead(code, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': 'http://127.0.0.1:3000',
      'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'authorization, apikey, content-type, accept, x-client-info, x-supabase-api-version, prefer, accept-profile, content-profile',
      ...extra,
    });
    response.end(data === undefined ? undefined : JSON.stringify(data));
  };
  if (request.method === 'OPTIONS') return prefix(204);
  if (url.pathname === '/auth/v1/token' && request.method === 'POST') {
    let body = '';
    for await (const chunk of request) body += chunk;
    const login = JSON.parse(body);
    if (login.email !== person.email || login.password !== 'Fixture-Only-For-Layout-Tests') {
      return prefix(400, { message: 'Invalid fixture credentials' });
    }
    return prefix(200, { access_token: token, token_type: 'bearer', expires_in: 3600, refresh_token: 'fixture-refresh', user: person });
  }
  if (request.headers.authorization !== 'Bearer ' + token) return prefix(401, { message: 'Local fixture sign-in required' });
  if (url.pathname === '/auth/v1/user') return prefix(200, person);
  const operation = url.pathname.split('/').at(-1);
  if (url.pathname.includes('/rpc/')) {
    switch (operation) {
      case 'finance_read': return prefix(200, { mode: 'official', me: personId, secretary: personId, admin: false, verified: true, closed: null, people: [{ id: personId, name: profile.full_name, status: 'Active' }], events });
      case 'portal_role': return prefix(200, profile.club_position);
      case 'club_overview': return prefix(200, { cases: [], officers: {} });
      case 'club_roster': return prefix(200, [{ id: personId, name: profile.full_name }]);
      case 'club_payment_obligations': return prefix(200, [{ seq: 101, period, kind: 'Dues', note: 'Monthly dues', amount: 5000, paid: 0, available: 5000, legacy_unallocated: 0 }]);
      case 'club_payment_list': return prefix(200, { can_approve: true, can_review: true, admin: false, pending_count: 0, rows: [] });
      default:
        return prefix(request.method === 'POST' ? 405 : 404, { message: 'Operation is outside the read-only layout fixture' });
    }
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') return prefix(405, { message: 'No writes in layout fixture' });
  if (operation === 'profiles' || operation === 'member_directory') {
    const single = (request.headers.accept || '').includes('vnd.pgrst.object') || url.searchParams.has('id');
    return prefix(200, single ? profile : [profile]);
  }
  if (operation === 'notifications') return prefix(200, [], { 'Content-Range': '*/0' });
  return prefix(200, []);
}).listen(54321, '127.0.0.1');
