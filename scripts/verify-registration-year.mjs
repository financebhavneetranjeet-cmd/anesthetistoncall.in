import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { mock } from "node:test";
import ts from "typescript";
import { z } from "zod";

const db = new DatabaseSync(":memory:");
for (const file of readdirSync("drizzle").filter(file => file.endsWith(".sql")).sort()) {
  db.exec(readFileSync(`drizzle/${file}`, "utf8"));
}

const DB = {
  prepare(sql) {
    let args = [];
    const statement = db.prepare(sql);
    return {
      bind(...values) { args = values; return this; },
      async first() { return statement.get(...args) ?? null; },
      async all() { return { results: statement.all(...args) }; },
      async run() { return statement.run(...args); },
    };
  },
  async batch(statements) {
    db.exec("BEGIN");
    try {
      for (const statement of statements) await statement.run();
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  },
};

const modules = {
  "cloudflare:workers": { env: { DB } },
  zod: { z },
  "next/server": { NextResponse: Response },
  "@/lib/server/admin": { isAdmin: async () => true },
  "@/lib/server/session": { createSession: async () => {}, getSessionUser: async () => ({}), isVerifiedPlatformUser: () => true },
  "@/lib/server/audit": { recordAdminAudit: async () => {} },
  "@/lib/server/web-push": { notifyAdminsOfRegistration: async () => {}, sendWebPush: async () => {} },
};

function load(file) {
  const exports = {};
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  new Function("require", "exports", outputText)(id => {
    assert.ok(modules[id], `Unexpected import ${id}`);
    return modules[id];
  }, exports);
  return exports;
}

for (const name of ["auth/email", "auth/otp", "auth/roles", "auth/registration-year", "auth/medical-register-verification", "server/http"]) {
  modules[`@/lib/${name}`] = load(`lib/${name}.ts`);
}

const { parseRegistrationYear } = modules["@/lib/auth/registration-year"];
mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-31T23:59:59Z") });
const registration = load("app/api/clinicians/register/route.ts");
const approvals = load("app/api/admin/clinicians/route.ts");
const decision = load("app/api/admin/clinicians/[id]/approve/route.ts");
const directory = load("app/api/members/route.ts");

function post(data) {
  return new Request("https://test.example", { method: "POST", body: JSON.stringify(data) });
}

const challengeId = crypto.randomUUID();
const details = {
  challengeId, fullName: "Test Doctor", mobile: "9000000000", email: "doctor@example.test",
  role: "anesthetist", stateCouncil: "Punjab Medical Council", registrationNumber: "TEST-000",
  qualification: "MD", city: "Amritsar",
};
const submit = registrationYear => registration.POST(post({ ...details, registrationYear }));

for (const value of ["", "20", "02026", "2026-01-01", "2e03", "2000.5", " 2026", "1899", "2027"]) {
  assert.equal(parseRegistrationYear(value), null, value);
}
for (const value of [undefined, null, "2026", 202.6, 1899, 2027, 1700000000000]) {
  assert.equal((await submit(value)).status, 400, String(value));
}

const seedOtp = db.prepare(`INSERT INTO otp_challenges (id, mobile, purpose, status, expires_at)
  VALUES (?, ?, 'registration', 'verified', datetime('now', '+1 hour'))`);
const storedYear = db.prepare("SELECT registration_year AS year, typeof(registration_year) AS storage FROM clinician_profiles WHERE id=?");

for (const [index, year] of [1900, 1965, 1970, 1985, 2000, 2015, 2020, 2026, 2027].entries()) {
  if (year === 2027) mock.timers.tick(1000);
  details.challengeId = crypto.randomUUID();
  details.mobile = String(9000000000 + index);
  details.registrationNumber = `TEST-${year}`;
  seedOtp.run(details.challengeId, details.mobile);

  const parsed = parseRegistrationYear(String(year));
  assert.equal(parsed, year);
  const response = await submit(parsed);
  const data = await response.json();
  assert.equal(response.status, 201, JSON.stringify(data));
  const { id } = data.clinician;
  const verify = mode => decision.POST(post({ mode }), { params: Promise.resolve({ id }) });

  for (const mode of ["failed", "unavailable"]) {
    assert.equal((await verify(mode)).status, 200);
    const queue = await (await approvals.GET()).json();
    const entry = queue.clinicians.find(clinician => clinician.id === id);
    assert.equal(entry.pmcVerificationStatus, mode);
    assert.equal(entry.registrationYear, year);
    assert.equal(storedYear.get(id).year, year);
    assert.equal(storedYear.get(id).storage, "integer");
  }

  const { userId } = db.prepare("SELECT user_id AS userId FROM clinician_profiles WHERE id=?").get(id);
  db.prepare(`INSERT INTO verification_documents (id,user_id,document_type,object_key,file_name,content_type,size_bytes)
    VALUES (?,?,'pmc_certificate',?,'certificate.pdf','application/pdf',1)`).run(id, userId, id);
  assert.equal((await verify("verified")).status, 200);
  assert.equal(storedYear.get(id).year, year);
  const members = await (await directory.GET()).json();
  assert.equal(members.members.find(member => member.id === userId).registrationYear, year);
}
mock.timers.reset();
db.close();
console.log("Registration years passed API, SQLite integer storage, failed/unavailable verification, Admin Approval, member profile and January rollover checks.");
