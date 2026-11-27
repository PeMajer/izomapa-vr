import assert from 'node:assert/strict';
const worker = (await import('../hlaseni/worker.js')).default;
let runs = 0;
const DB = { prepare: () => ({ bind: () => ({ first: async () => ({ n: 0 }), run: async () => { runs++; }, all: async () => ({ results: [] }) }) }) };
const ASSETS = { fetch: async () => new Response('assets') };
const env = { DB, ASSETS, ADMIN_PASSWORD: 'žluťoučký kůň', SALT: 'tajne' };
const body = JSON.stringify({ target: 'pt:50.77,15.05', note: 'tady nic není' });
const rep = (e) => worker.fetch(new Request('http://x/api/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body }), e);
let r = await rep({ ...env, SALT: '' });
assert.equal(r.status, 503); assert.match((await r.json()).msg, /wrangler secret put SALT/); assert.equal(runs, 0, 'bez SALT nic neuloží');
r = await rep(env); assert.equal(r.status, 200); assert.equal(runs, 1);
// Basic auth z UTF-8 bajtů (jako prohlížeč s charset="UTF-8")
const auth = (pw) => 'Basic ' + Buffer.from('admin:' + pw, 'utf8').toString('base64');
const adm = (pw, init = {}) => worker.fetch(new Request('http://x/api/admin/list', { ...init, headers: { authorization: auth(pw), ...init.headers } }), env);
assert.equal((await adm('žluťoučký kůň')).status, 200, 'heslo s diakritikou projde');
assert.equal((await adm('zlutoucky kun')).status, 401);
assert.equal((await adm('žluťoučký kůň!')).status, 401, 'jiná délka');
assert.equal((await worker.fetch(new Request('http://x/admin', { headers: { authorization: 'Basic %%%' } }), env)).status, 401, 'vadné base64');
const set = (ct) => worker.fetch(new Request('http://x/api/admin/status', { method: 'POST', headers: { authorization: auth('žluťoučký kůň'), ...(ct ? { 'content-type': ct } : {}) },
  body: JSON.stringify({ target: 'pt:1,1', status: 'vyreseno' }) }), env);
assert.equal((await set('text/plain')).status, 415, 'formulář text/plain (CSRF) neprojde');
assert.equal((await set('')).status, 415);
assert.equal((await set('application/json')).status, 200);
console.log('OK: bez SALT 503, heslo s diakritikou, 415 bez JSON u admin POST');
