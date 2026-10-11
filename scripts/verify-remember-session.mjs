import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { transpileModule, ModuleKind } from 'typescript';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const source = readFileSync('lib/server/session.ts', 'utf8');
const cookieWrites = [];
let token = 'remembered-device-token';
let changes = 1;
let lastQuery;
const db = { prepare(sql) { return { bind(...args) { lastQuery = { sql, args }; return { async run() { return { meta: { changes } }; } }; } }; } };
const jar = { get() { return token ? { value: token } : undefined; }, set(...args) { cookieWrites.push(args); }, delete() { token = null; } };
const exports = {};
vm.runInNewContext(transpileModule(source, { compilerOptions: { module: ModuleKind.CommonJS } }).outputText, {
 exports, crypto: webcrypto, TextEncoder, Date,
 require(name) { if (name === 'cloudflare:workers') return { env: { DB: db } }; if (name === 'next/headers') return { cookies: async () => jar }; throw Error(name); },
});
const start = Date.now();
await exports.createSession('user1');
assert.ok(cookieWrites[0][2].expires.getTime() >= start + 364 * 86400000);
assert.equal(cookieWrites[0][2].httpOnly, true);
assert.equal(cookieWrites[0][2].secure, true);
assert.equal(await exports.renewSession(), true);
const { sql } = lastQuery;
// Execute the real renewal query against SQLite to verify expired and restricted sessions cannot renew.
const result = execFileSync('python', ['-c', `import sqlite3,sys,json
c=sqlite3.connect(':memory:')
c.executescript("CREATE TABLE users(id TEXT,account_status TEXT,status TEXT); CREATE TABLE sessions(token_hash TEXT,user_id TEXT,expires_at TEXT);")
results=[]
for status,account,expiry in [('verified','active','2999-01-01'),('verified','active','2000-01-01'),('verified','blocked','2999-01-01'),('suspended','active','2999-01-01')]:
 c.execute('DELETE FROM sessions');c.execute('DELETE FROM users')
 c.execute('INSERT INTO users VALUES(?,?,?)',('u',account,status));c.execute('INSERT INTO sessions VALUES(?,?,?)',('hash','u',expiry))
 results.append(c.execute(sys.argv[1],('2999-02-01','hash')).rowcount)
print(json.dumps(results))`, sql], { encoding: 'utf8' });
assert.deepEqual(JSON.parse(result), [1,0,0,0]);
changes = 0;
const count = cookieWrites.length;
assert.equal(await exports.renewSession(), false);
assert.equal(cookieWrites.length, count);
await exports.clearSession();
assert.match(lastQuery.sql, /DELETE FROM sessions/);
assert.equal(await exports.renewSession(), false);
console.log('Remembered-session tests passed: persistent secure cookies, renewal, expired/blocked/suspended rejection, logout revocation.');
