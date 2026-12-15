import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';

const configuredDatabase = process.env.TEST_DATABASE_URL;
if (!configuredDatabase) throw new Error('Set TEST_DATABASE_URL to a migrated, disposable local PostgreSQL database.');
const database = new URL(configuredDatabase);
if (!['postgresql:', 'postgres:'].includes(database.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(database.hostname)) {
  throw new Error('Use a disposable local PostgreSQL database.');
}

let apiProcess;
let baseUrl;
before(async () => {
  apiProcess = spawn(process.execPath, ['-r', 'ts-node/register', 'src/index.ts'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: {
      ...process.env, DATABASE_URL: database.href, PORT: '0', RESET_EMAIL_API_KEY: '', RESET_EMAIL_FROM: '',
      JWT_SECRET: randomBytes(32).toString('hex'), ALLOW_LEGACY_PASSWORD_UPGRADE: 'false',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  baseUrl = await new Promise((resolve, reject) => {
    let output = '';
    const startupTimeout = setTimeout(() => reject(new Error('The test API did not start.')), 20_000);
    apiProcess.stdout.on('data', (chunk) => {
      output += chunk;
      const port = output.match(/running on port (\d+)/)?.[1];
      if (port) {
        clearTimeout(startupTimeout);
        resolve(new URL(`http://127.0.0.1:${port}`));
      }
    });
    apiProcess.stderr.pipe(process.stderr);
    apiProcess.once('error', (error) => { clearTimeout(startupTimeout); reject(error); });
    apiProcess.once('exit', (code) => { clearTimeout(startupTimeout); reject(new Error(`Test API exited with code ${code}.`)); });
  });
});

after(() => { apiProcess?.kill(); });

async function request(path, { method = 'GET', body, token, expected = 200 } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(new URL(path, baseUrl), { method, body: JSON.stringify(body), headers });
  const result = await response.text();
  assert.equal(response.status, expected, `${method} ${path}: ${result}`);
  return result ? JSON.parse(result) : null;
}

async function account(name) {
  const email = `${randomUUID()}@example.test`;
  const password = 'Local smoke password 123';
  await request('/api/auth/register', { method: 'POST', expected: 201, body: { name, email, password } });
  return request('/api/auth/login', { method: 'POST', body: { email, password } });
}

test('draft, publication, recipient delivery, and archival', async () => {
  const owner = await account('Local owner');
  const other = await account('Local collaborator');
  const secret = 'Meet me where we first had coffee.';
  const { user } = await request('/api/auth/me', { token: owner.token });
  assert.equal(user.id, owner.user.id);
  const created = await request('/api/proposals', {
    method: 'POST', token: owner.token, expected: 201,
    body: {
      recipientName: 'Maya', senderName: 'Alex', intro: 'I have something to ask.',
      question: 'Would you go on a date with me?',
      followUp: { type: 'date_plan', note: secret },
    },
  });
  const { id, slug } = created.proposal;
  const creatorPath = `/api/proposals/${id}`;
  const publicPath = `/api/public/proposals/${slug}`;
  const reply = { answer: 'yes', submissionKey: randomUUID() };
  assert.equal(created.proposal.published, false);

  try {
    await request(creatorPath, { token: other.token, expected: 404 });
    await request(`${creatorPath}/responses`, { token: other.token, expected: 404 });
    await request(publicPath, { expected: 404 });
    await request(`${publicPath}/respond`, { method: 'POST', body: reply, expected: 404 });

    const publish = await request(`${creatorPath}/status`, {
      method: 'PATCH', token: owner.token, body: { status: 'published' },
    });
    assert.equal(publish.proposal.published, true);
    const opened = await request(publicPath);
    assert.equal(opened.proposal.senderName, 'Alex');
    assert.equal(opened.proposal.intro, 'I have something to ask.');
    assert.equal(JSON.stringify(opened).includes(secret), false);
    await request(`${publicPath}/visit`, { method: 'POST', body: {}, expected: 204 });

    const submissions = await Promise.all([1, 2].map(() => request(`${publicPath}/respond`, { method: 'POST', body: reply })));
    assert.deepEqual(submissions[0], submissions[1]);
    assert.equal(submissions[0].followUp.note, secret);
    const beforePlan = await request(`${creatorPath}/responses`, { token: owner.token });
    assert.equal(beforePlan.responses.length, 1);
    assert.equal(beforePlan.responses[0].answer, 'yes');
    assert.equal(beforePlan.responses[0].planDate, null);
    assert.equal(beforePlan.visitorCount, 1);

    await request(`${publicPath}/plan`, {
      method: 'PUT', body: { submissionKey: reply.submissionKey, plan: {
        type: 'date_plan', date: '2035-01-15', time: '17:30', activity: 'Coffee', location: 'Cafe',
      } },
    });
    const decline = await request(`${publicPath}/respond`, {
      method: 'POST', body: { answer: 'not_now', submissionKey: randomUUID() },
    });
    assert.equal(decline.followUp, null);

    const history = await request(`${creatorPath}/responses`, { token: owner.token });
    assert.equal(history.responses.length, 2);
    assert.equal(history.responses[0].answer, 'not_now');
    assert.equal(history.responses[1].planActivity, 'Coffee');
    assert.equal('submissionKey' in history.responses[1], false);

    await request(`${creatorPath}/status`, { method: 'PATCH', token: owner.token, body: { status: 'archived' } });
    await request(publicPath, { expected: 404 });
    await request(`${publicPath}/visit`, { method: 'POST', body: {}, expected: 404 });
    await request(`${publicPath}/respond`, { method: 'POST', body: reply, expected: 404 });
    const republished = await request(`${creatorPath}/status`, { method: 'PATCH', token: owner.token, body: { status: 'published' } });
    assert.equal(republished.proposal.slug, slug);
    assert.equal(republished.proposal.archivedAt, null);
    assert.equal(republished.proposal.publishedAt, publish.proposal.publishedAt);
    await request(publicPath);
  } finally {
    await request(creatorPath, { method: 'DELETE', token: owner.token, expected: 204 });
  }
});
