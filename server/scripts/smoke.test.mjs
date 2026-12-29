import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import sharp from 'sharp';
import { calendarContents } from '../../client/src/proposals/calendar.js';

const configuredDatabase = process.env.TEST_DATABASE_URL;
if (!configuredDatabase) throw new Error('Set TEST_DATABASE_URL to a migrated, disposable local PostgreSQL database.');
const database = new URL(configuredDatabase);
if (!['postgresql:', 'postgres:'].includes(database.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(database.hostname)) {
  throw new Error('Use a disposable local PostgreSQL database.');
}

let apiProcess;
let baseUrl;
let prisma;
let deliverReplyNotifications;
before(async () => {
  const require = createRequire(import.meta.url);
  require('ts-node/register');
  process.env.DATABASE_URL = database.href;
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  process.env.CLIENT_URL = 'http://127.0.0.1:5173';
  ({ prisma } = require('../src/db.ts'));
  ({ deliverReplyNotifications } = require('../src/replyNotifications.ts'));
  apiProcess = spawn(process.execPath, ['-r', 'ts-node/register', 'src/index.ts'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: {
      ...process.env, DATABASE_URL: database.href, PORT: '0', RESET_EMAIL_API_KEY: '', RESET_EMAIL_FROM: '',
      REPLY_EMAIL_API_KEY: '', REPLY_EMAIL_FROM: '',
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

after(async () => {
  apiProcess?.kill();
  await prisma?.$disconnect();
});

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
  assert.deepEqual(await request('/ready'), { status: 'ready' });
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
      signature: 'Always, Alex', theme: 'garden',
      followUp: { type: 'date_plan', note: secret },
    },
  });
  const { id, slug } = created.proposal;
  const creatorPath = `/api/proposals/${id}`;
  const publicPath = `/api/public/proposals/${slug}`;
  const reply = { answer: 'yes', submissionKey: randomUUID() };
  assert.equal(created.proposal.published, false);
  assert.equal(created.proposal.notifyOnReply, false);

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
    assert.equal(opened.proposal.signature, 'Always, Alex');
    assert.equal(opened.proposal.theme, 'garden');
    assert.equal(JSON.stringify(opened).includes(secret), false);
    await request(creatorPath, { method: 'PUT', token: owner.token, body: { theme: 'midnight' } });
    const restyled = await request(publicPath);
    assert.equal(restyled.proposal.theme, 'midnight');
    for (const theme of ['cherry-blossom', 'red-velvet', 'lavender-dream']) {
      await request(creatorPath, { method: 'PUT', token: owner.token, body: { theme } });
      const themedLetter = await request(publicPath);
      assert.equal(themedLetter.proposal.theme, theme);
    }
    await request(creatorPath, { method: 'PUT', token: owner.token, body: { theme: restyled.proposal.theme } });
    assert.equal(restyled.proposal.intro, opened.proposal.intro);
    assert.equal(restyled.proposal.signature, opened.proposal.signature);
    await request(`${publicPath}/visit`, { method: 'POST', body: {}, expected: 204 });
    await request(creatorPath, { method: 'PUT', token: owner.token, body: { notifyOnReply: true } });

    const submissions = await Promise.all([1, 2].map(() => request(`${publicPath}/respond`, { method: 'POST', body: reply })));
    assert.deepEqual(submissions[0], submissions[1]);
    assert.equal(submissions[0].followUp.note, secret);
    const beforePlan = await request(`${creatorPath}/responses`, { token: owner.token });
    assert.equal(beforePlan.responses.length, 1);
    assert.equal(beforePlan.responses[0].answer, 'yes');
    assert.equal(beforePlan.responses[0].planDate, null);
    assert.equal(beforePlan.visitorCount, 1);
    const responseId = beforePlan.responses[0].id;
    const job = await prisma.replyNotification.findUnique({ where: { responseId } });
    assert.ok(job);
    const deliveries = [];
    await deliverReplyNotifications(async (notice) => {
      if (notice.key === `reply/${responseId}`) deliveries.push(notice);
    });
    await deliverReplyNotifications(async (notice) => {
      if (notice.key === `reply/${responseId}`) deliveries.push(notice);
    });
    assert.deepEqual(deliveries, [{
      key: `reply/${responseId}`,
      email: owner.user.email,
      dashboardUrl: `http://127.0.0.1:5173/responses/${id}`,
    }]);
    await request(creatorPath, { method: 'PUT', token: owner.token, body: { notifyOnReply: false } });

    const savedPlan = await request(`${publicPath}/plan`, {
      method: 'PUT', body: { submissionKey: reply.submissionKey, plan: {
        type: 'date_plan', date: '2035-01-15', time: '17:30', activity: 'Coffee', location: 'Cafe',
        calendar: { startsAt: '2035-01-15T12:00:00.000Z', timeZone: 'Asia/Kolkata' },
      } },
    });
    assert.equal(savedPlan.calendar.eventId, responseId);
    const neutral = calendarContents(savedPlan.calendar, false, responseId, new Date('2035-01-01'));
    assert.match(neutral, /DTSTART:20350115T120000Z/);
    assert.doesNotMatch(neutral, /Coffee|Cafe/);
    const optional = calendarContents(savedPlan.calendar, true, responseId);
    assert.match(optional, /DESCRIPTION:Coffee\r\nLOCATION:Cafe/);
    await request(`${publicPath}/plan`, {
      method: 'PUT', expected: 400, body: { submissionKey: reply.submissionKey, plan: {
        type: 'date_plan', date: '2035-01-15', time: '17:30', activity: 'Coffee',
        calendar: { startsAt: '2035-01-15T13:00:00.000Z', timeZone: 'Asia/Kolkata' },
      } },
    });
    await request(`${publicPath}/respond`, {
      method: 'POST', expected: 400, body: { answer: 'not_now', submissionKey: randomUUID() },
    });

    const history = await request(`${creatorPath}/responses`, { token: owner.token });
    assert.equal(history.responses.length, 1);
    assert.equal(history.responses[0].answer, 'yes');
    assert.equal(history.responses[0].planActivity, 'Coffee');
    assert.equal(history.responses[0].planTimeZone, 'Asia/Kolkata');
    assert.equal(history.responses[0].planStartsAt, savedPlan.calendar.startsAt);
    assert.equal('submissionKey' in history.responses[0], false);

    await request(`${creatorPath}/status`, { method: 'PATCH', token: owner.token, body: { status: 'archived' } });
    await request(publicPath, { expected: 404 });
    await request(`${publicPath}/visit`, { method: 'POST', body: {}, expected: 404 });
    await request(`${publicPath}/respond`, { method: 'POST', body: reply, expected: 404 });
    const republished = await request(`${creatorPath}/status`, { method: 'PATCH', token: owner.token, body: { status: 'published' } });
    assert.equal(republished.proposal.slug, slug);
    assert.equal(republished.proposal.archivedAt, null);
    assert.equal(republished.proposal.publishedAt, publish.proposal.publishedAt);
    await request(publicPath);

    const protectedLetter = await request(creatorPath, {
      method: 'PUT', token: owner.token, body: { passcode: 'example passcode', expiresAt: '2099-01-01T00:00:00.000Z' },
    });
    assert.equal(protectedLetter.proposal.hasPasscode, true);
    assert.equal('passcodeHash' in protectedLetter.proposal, false);
    const locked = await request(publicPath, { expected: 403 });
    assert.equal(locked.code, 'passcode_required');
    assert.equal('proposal' in locked, false);
    await request(`${publicPath}/respond`, { method: 'POST', body: reply, expected: 403 });
    await request(`${publicPath}/visit`, { method: 'POST', body: {}, expected: 403 });
    const plan = { submissionKey: reply.submissionKey, plan: { type: 'date_plan', date: '2035-01-15', time: '17:30', activity: 'Coffee' } };
    await request(`${publicPath}/plan`, { method: 'PUT', body: plan, expected: 403 });
    await request(`${publicPath}/unlock`, { method: 'POST', body: { passcode: 'wrong passcode' }, expected: 403 });
    const access = await request(`${publicPath}/unlock`, { method: 'POST', body: { passcode: 'example passcode' } });
    const unlocked = await request(publicPath, { token: access.token });
    assert.deepEqual(unlocked.proposal, restyled.proposal);
    await request(`${publicPath}/respond`, { method: 'POST', body: reply, token: access.token });
    await request(`${publicPath}/plan`, { method: 'PUT', body: plan, token: access.token });
    await request(creatorPath, { method: 'PUT', token: owner.token, body: { passcode: 'replacement passcode' } });
    await request(publicPath, { token: access.token, expected: 403 });
    const replacement = await request(`${publicPath}/unlock`, { method: 'POST', body: { passcode: 'replacement passcode' } });
    await request(creatorPath, { method: 'PUT', token: owner.token, body: { expiresAt: '2020-01-01T00:00:00.000Z' } });
    await request(publicPath, { token: replacement.token, expected: 404 });
    await request(`${publicPath}/respond`, { method: 'POST', body: reply, token: replacement.token, expected: 404 });
    await request(`${publicPath}/unlock`, { method: 'POST', body: { passcode: 'replacement passcode' }, expected: 404 });
    await request(creatorPath, { method: 'PUT', token: owner.token, body: { passcode: null, expiresAt: null } });
    await request(publicPath);

    const image = await sharp({ create: { width: 16, height: 16, channels: 3, background: '#ffdddd' } })
      .withMetadata({ orientation: 1 }).jpeg().toBuffer();
    assert.ok((await sharp(image).metadata()).exif);
    const wav = Buffer.alloc(52);
    wav.write('RIFF', 0);
    wav.writeUInt32LE(44, 4);
    wav.write('WAVEfmt ', 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(8000, 24);
    wav.writeUInt32LE(8000, 28);
    wav.writeUInt16LE(1, 32);
    wav.writeUInt16LE(8, 34);
    wav.write('data', 36);
    wav.writeUInt32LE(8, 40);
    wav.fill(128, 44);
    const story = new FormData();
    story.append('files', new Blob([image], { type: 'image/jpeg' }), 'memory.jpg');
    story.append('files', new Blob([wav], { type: 'audio/wav' }), 'note.wav');
    story.append('manifest', JSON.stringify([
      { kind: 'photo', text: 'First coffee together', fileIndex: 0 },
      { kind: 'voice', text: 'This is the written voice note.', fileIndex: 1 },
    ]));
    const mediaPath = `${creatorPath}/media`;
    const putStory = (token, body) => fetch(new URL(mediaPath, baseUrl), {
      method: 'PUT', headers: { Authorization: `Bearer ${token}` }, body,
    });
    assert.equal((await putStory(other.token, story)).status, 404);
    const uploaded = await putStory(owner.token, story);
    assert.equal(uploaded.status, 200, await uploaded.clone().text());
    const { media } = await uploaded.json();
    assert.deepEqual(media.map(({ kind }) => kind), ['photo', 'voice']);
    const getAsset = (base, id, token) => fetch(new URL(`${base}/media/${id}`, baseUrl), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    assert.equal((await getAsset(creatorPath, media[0].id, other.token)).status, 404);
    const photo = await getAsset(publicPath, media[0].id);
    assert.equal(photo.headers.get('content-type'), 'image/webp');
    assert.equal((await sharp(Buffer.from(await photo.arrayBuffer())).metadata()).exif, undefined);
    assert.deepEqual(Buffer.from(await (await getAsset(publicPath, media[1].id)).arrayBuffer()), wav);
    await request(creatorPath, { method: 'PUT', token: owner.token, body: { passcode: 'media passcode' } });
    assert.equal((await getAsset(publicPath, media[0].id)).status, 403);
    const mediaAccess = await request(`${publicPath}/unlock`, { method: 'POST', body: { passcode: 'media passcode' } });
    assert.equal((await getAsset(publicPath, media[0].id, mediaAccess.token)).status, 200);
    const opensAt = '2090-03-14T12:00:00.000Z';
    await request(creatorPath, { method: 'PUT', token: owner.token, body: { opensAt } });
    const scheduled = await request(publicPath, { token: mediaAccess.token, expected: 423 });
    assert.equal(scheduled.code, 'scheduled');
    assert.equal(scheduled.opensAt, opensAt);
    assert.deepEqual(Object.keys(scheduled).sort(), ['code', 'error', 'opensAt', 'serverTime']);
    assert.equal((await getAsset(publicPath, media[0].id, mediaAccess.token)).status, 423);
    await request(`${publicPath}/unlock`, { method: 'POST', body: { passcode: 'media passcode' }, expected: 423 });
    await request(`${publicPath}/visit`, { method: 'POST', body: {}, token: mediaAccess.token, expected: 423 });
    await request(`${publicPath}/respond`, { method: 'POST', body: reply, token: mediaAccess.token, expected: 423 });
    await request(`${publicPath}/plan`, { method: 'PUT', body: plan, token: mediaAccess.token, expected: 423 });
    await request(creatorPath, { method: 'PUT', token: owner.token, body: { expiresAt: opensAt }, expected: 400 });
    assert.equal((await request(creatorPath, { token: owner.token })).proposal.intro, 'I have something to ask.');
    assert.equal((await getAsset(creatorPath, media[0].id, owner.token)).status, 200);
    await request(creatorPath, { method: 'PUT', token: owner.token, body: { opensAt: '2020-01-01T00:00:00.000Z' } });
    await request(publicPath, { expected: 403 });
    assert.equal((await getAsset(publicPath, media[0].id, mediaAccess.token)).status, 200);
    const keepVoice = new FormData();
    keepVoice.append('manifest', JSON.stringify([{ ...media[1], text: 'Edited transcript.' }]));
    assert.equal((await putStory(owner.token, keepVoice)).status, 200);
    assert.equal((await getAsset(publicPath, media[0].id, mediaAccess.token)).status, 404);
    await request(creatorPath, { method: 'PUT', token: owner.token, body: { expiresAt: '2020-01-02T00:00:00.000Z' } });
    assert.equal((await getAsset(publicPath, media[1].id, mediaAccess.token)).status, 404);
  } finally {
    await request(creatorPath, { method: 'DELETE', token: owner.token, expected: 204 });
  }
});
