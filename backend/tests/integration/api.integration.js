// End-to-end API test against a real PostgreSQL database.
//
//   1. Create the tables      (npx prisma migrate dev)
//   2. Seed roles and admin   (npm run db:seed)
//   3. npm run test:db
//
// It boots the API in-process and signs in as real users. Every account it creates has a
// random name, so it can be run repeatedly.

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { randomBytes } from 'node:crypto';

process.env.NODE_ENV = 'test';
const { env } = await import('../../src/config/env.js');
const { prisma } = await import('../../src/config/prisma.js');
const { createApp } = await import('../../src/app.js');

const ADMIN_EMAIL = (process.env.SEED_ADMIN_EMAIL || `admin@${env.MAIL_DOMAIN}`).toLowerCase();
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD;
const PASSWORD = 'Str0ng!Passw0rd';
const run = randomBytes(3).toString('hex');

let server;
let base;

function makeClient() {
  const jar = new Map();
  let csrf;
  const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
  const absorb = (response) => {
    for (const line of response.headers.getSetCookie()) {
      const [pair] = line.split(';');
      const [name, ...rest] = pair.split('=');
      const value = rest.join('=');
      if (/Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(line)) jar.delete(name);
      else jar.set(name, value);
    }
  };
  async function request(method, path, body, { form } = {}) {
    if (!csrf && method !== 'GET') {
      const r = await fetch(`${base}/api/auth/csrf`, { headers: { cookie: cookieHeader() } });
      absorb(r);
      csrf = (await r.json()).csrfToken;
    }
    const headers = { cookie: cookieHeader(), origin: env.FRONTEND_ORIGIN };
    if (method !== 'GET') headers['x-csrf-token'] = csrf;
    let payload;
    if (form) payload = form;
    else if (body !== undefined) {
      headers['content-type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const response = await fetch(`${base}/api${path}`, { method, headers, body: payload });
    absorb(response);
    const type = response.headers.get('content-type') ?? '';
    const data = type.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer());
    return { status: response.status, data };
  }
  return {
    get: (path) => request('GET', path),
    post: (path, body, opts) => request('POST', path, body, opts),
    patch: (path, body) => request('PATCH', path, body),
    put: (path, body) => request('PUT', path, body),
    del: (path) => request('DELETE', path),
    async login(email, password) {
      return request('POST', '/auth/login', { email, password });
    },
  };
}

async function signedIn(email, password) {
  const client = makeClient();
  const result = await client.login(email, password);
  assert.equal(result.status, 200, `login failed for ${email}: ${JSON.stringify(result.data)}`);
  return client;
}

const newUser = (admin, role, name) =>
  admin.post('/admin/users', { displayName: name, username: `${name.toLowerCase().replace(/\s/g, '.')}.${run}`, role, password: PASSWORD });

before(async () => {
  assert.ok(ADMIN_PASSWORD, 'Set SEED_ADMIN_PASSWORD in backend/.env (the same one used for the seed).');
  server = createApp().listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  server?.close();
  await prisma.$disconnect();
});

describe('sign-in and roles', () => {
  test('the administrator can sign in and is sent to the admin dashboard', async () => {
    const client = makeClient();
    const result = await client.login(ADMIN_EMAIL, ADMIN_PASSWORD);
    assert.equal(result.status, 200);
    assert.equal(result.data.redirectTo, '/admin/dashboard');
    assert.equal(result.data.user.primaryRole, 'SUPER_ADMIN');
    assert.equal((await client.get('/auth/me')).status, 200);
  });

  test('wrong passwords and external addresses are rejected', async () => {
    const client = makeClient();
    assert.equal((await client.login(ADMIN_EMAIL, 'wrong-password-1A!')).status, 401);
    assert.equal((await client.login('someone@gmail.com', PASSWORD)).status, 400);
  });

  test('requests without a session are refused', async () => {
    assert.equal((await makeClient().get('/mail/summary')).status, 401);
    assert.equal((await makeClient().get('/admin/users')).status, 401);
  });

  test('an admin creates a Support account who lands on the support dashboard', async () => {
    const admin = await signedIn(ADMIN_EMAIL, ADMIN_PASSWORD);
    const created = await newUser(admin, 'SUPPORT', 'Maya Support');
    assert.equal(created.status, 201, JSON.stringify(created.data));
    assert.equal(created.data.user.primaryRole, 'SUPPORT');
    assert.equal(created.data.user.mailbox.status, 'ACTIVE');

    assert.equal((await newUser(admin, 'SUPPORT', 'Maya Support')).status, 409);

    const support = makeClient();
    const login = await support.login(created.data.user.email, PASSWORD);
    assert.equal(login.data.redirectTo, '/support/dashboard');
    assert.equal((await newUser(support, 'USER', 'Nope Nobody')).status, 403);
  });

  test('an ADMIN can create Support and User accounts but not other Admins', async () => {
    const root = await signedIn(ADMIN_EMAIL, ADMIN_PASSWORD);
    const admin = await newUser(root, 'ADMIN', 'Alex Admin');
    assert.equal(admin.status, 201);
    const client = await signedIn(admin.data.user.email, PASSWORD);
    assert.equal((await newUser(client, 'SUPPORT', 'Sam Support')).status, 201);
    assert.equal((await newUser(client, 'USER', 'Una User')).status, 201);
    assert.equal((await newUser(client, 'ADMIN', 'Eve Admin')).status, 403);
    assert.equal((await client.post('/admin/users', { displayName: 'X Y', username: `xy${run}`, role: 'SUPER_ADMIN', password: PASSWORD })).status, 400);
  });
});

describe('mail', () => {
  let alice;
  let bob;
  let aliceAddress;
  let bobAddress;
  let sentId;
  let attachmentName;

  before(async () => {
    const root = await signedIn(ADMIN_EMAIL, ADMIN_PASSWORD);
    const a = await newUser(root, 'USER', 'Alice Mail');
    const b = await newUser(root, 'USER', 'Bob Mail');
    aliceAddress = a.data.user.email;
    bobAddress = b.data.user.email;
    alice = await signedIn(aliceAddress, PASSWORD);
    bob = await signedIn(bobAddress, PASSWORD);
  });

  test('a new mailbox has default labels, a welcome message and storage', async () => {
    const { data } = await alice.get('/mail/summary');
    assert.deepEqual(data.labels.map((l) => l.name).sort(), ['Finance', 'Personal', 'Work']);
    assert.equal(data.unread.INBOX, 1);
    assert.ok(data.storage.quotaBytes > 0);
    const inbox = await alice.get('/mail/messages?view=INBOX');
    assert.equal(inbox.data.total, 1);
    assert.equal(inbox.data.items[0].subject, 'Welcome to MailFlow');
    assert.equal(inbox.data.items[0].senderVerified, true);
  });

  test('attachments: uploads work, executables are refused', async () => {
    const good = new FormData();
    good.append('file', new Blob(['quarterly numbers\n1,2,3'], { type: 'text/plain' }), 'report.csv');
    const up = await alice.post('/mail/attachments', undefined, { form: good });
    assert.equal(up.status, 201, JSON.stringify(up.data));
    attachmentName = up.data.attachment;
    assert.equal(up.data.attachment.contentType, 'text/csv');

    const bad = new FormData();
    bad.append('file', new Blob(['MZ'], { type: 'application/octet-stream' }), 'setup.exe');
    assert.equal((await alice.post('/mail/attachments', undefined, { form: bad })).status, 400);
  });

  test('sending to a MailFlow user delivers; an external address is reported as waiting', async () => {
    const result = await alice.post('/mail/messages/send', {
      to: [bobAddress, 'friend@gmail.com'],
      subject: `Quarterly report ${run}`,
      html: '<p>Hello <b>Bob</b></p><script>alert(1)</script><img src=x onerror=alert(2)>',
      attachmentIds: [attachmentName.id],
    });
    assert.equal(result.status, 201, JSON.stringify(result.data));
    sentId = result.data.id;
    assert.equal(result.data.delivery.status, 'PENDING');
    const byAddress = Object.fromEntries(result.data.delivery.results.map((r) => [r.address, r.status]));
    assert.equal(byAddress[bobAddress], 'delivered');
    assert.equal(byAddress['friend@gmail.com'], 'pending');

    const sent = await alice.get(`/mail/messages/${sentId}`);
    assert.equal(sent.data.message.folder, 'SENT');
    assert.equal(sent.data.message.deliveryStatus, 'PENDING');
  });

  test('the recipient gets a clean, verified copy with the attachment', async () => {
    const inbox = await bob.get('/mail/messages?view=INBOX');
    const item = inbox.data.items.find((m) => m.subject === `Quarterly report ${run}`);
    assert.ok(item, 'message arrived');
    assert.equal(item.isRead, false);
    assert.equal(item.hasAttachments, true);
    assert.equal(item.senderVerified, true);
    assert.equal(item.fromAddress, aliceAddress);

    const detail = (await bob.get(`/mail/messages/${item.id}`)).data.message;
    assert.ok(detail.html.includes('<b>Bob</b>'));
    assert.ok(!/script|onerror/i.test(detail.html), 'unsafe HTML was removed');
    assert.equal(detail.attachments.length, 1);

    const file = await bob.get(`/mail/attachments/${detail.attachments[0].id}/download`);
    assert.equal(file.status, 200);
    assert.equal(file.data.toString(), 'quarterly numbers\n1,2,3');

    // Alice cannot fetch Bob's copy of the file, or his message.
    assert.equal((await alice.get(`/mail/attachments/${detail.attachments[0].id}/download`)).status, 404);
    assert.equal((await alice.get(`/mail/messages/${item.id}`)).status, 404);
  });

  test('stars, read state, archive, trash and restore', async () => {
    const inbox = (await bob.get('/mail/messages?view=INBOX')).data.items;
    const id = inbox.find((m) => m.subject === `Quarterly report ${run}`).id;
    const act = (action, extra = {}) => bob.post('/mail/messages/bulk', { ids: [id], action, ...extra });

    assert.equal((await act('markRead')).status, 200);
    assert.equal((await act('star')).status, 200);
    assert.equal((await bob.get('/mail/messages?view=STARRED')).data.total, 1);

    await act('archive');
    assert.equal((await bob.get('/mail/messages?view=ARCHIVE')).data.total, 1);
    await act('trash');
    assert.equal((await bob.get('/mail/messages?view=TRASH')).data.total, 1);
    assert.equal((await bob.get('/mail/messages?view=STARRED')).data.total, 0, 'trashed mail is not starred mail');
    await act('restore');
    assert.equal((await bob.get('/mail/messages?view=ARCHIVE')).data.total, 1, 'restored to where it came from');

    await act('spam');
    assert.equal((await bob.get('/mail/messages?view=SPAM')).data.total, 1);
    await act('notSpam');
    assert.equal((await bob.get('/mail/messages?view=INBOX')).data.items.some((m) => m.id === id), true);
  });

  test('deleting forever removes the message; only trash, spam and drafts can be emptied', async () => {
    const id = (await bob.get('/mail/messages?view=INBOX')).data.items[0].id;
    await bob.post('/mail/messages/bulk', { ids: [id], action: 'deleteForever' });
    assert.equal((await bob.get(`/mail/messages/${id}`)).status, 200, 'inbox mail is not deleted forever directly');
    await bob.post('/mail/messages/bulk', { ids: [id], action: 'trash' });
    const emptied = await bob.post('/mail/trash/empty');
    assert.equal(emptied.data.affected, 1);
    assert.equal((await bob.get(`/mail/messages/${id}`)).status, 404);
  });

  test('sending to an address that does not exist is reported and a bounce arrives', async () => {
    const result = await alice.post('/mail/messages/send', { to: [`nobody.${run}@${env.MAIL_DOMAIN}`], subject: 'Hello?', html: '<p>Anyone?</p>' });
    assert.equal(result.data.delivery.status, 'FAILED');
    const inbox = (await alice.get('/mail/messages?view=INBOX')).data.items;
    assert.ok(inbox.some((m) => m.fromAddress.startsWith('mailer-daemon@') && m.subject.startsWith('Delivery failure')));
  });

  test('drafts can be saved, edited, listed and sent', async () => {
    const first = await alice.post('/mail/messages/draft', { to: [bobAddress], subject: 'Draft one', html: '<p>wip</p>' });
    assert.equal(first.status, 200, JSON.stringify(first.data));
    const draftId = first.data.message.id;
    const second = await alice.post('/mail/messages/draft', { draftId, to: [bobAddress], subject: 'Draft final', html: '<p>done</p>' });
    assert.equal(second.data.message.id, draftId, 'same draft updated, not duplicated');
    assert.equal((await alice.get('/mail/messages?view=DRAFTS')).data.total, 1);
    assert.equal((await alice.get('/mail/summary')).data.drafts, 1);

    const sent = await alice.post('/mail/messages/send', { draftId, to: [bobAddress], subject: 'Draft final', html: '<p>done</p>' });
    assert.equal(sent.data.delivery.status, 'DELIVERED');
    assert.equal((await alice.get('/mail/messages?view=DRAFTS')).data.total, 0);
    assert.equal((await alice.get(`/mail/messages/${draftId}`)).data.message.folder, 'SENT');
  });

  test('labels: create, apply, filter, delete', async () => {
    const created = await bob.post('/mail/labels', { name: `Trips ${run}`, color: '#ea580c' });
    assert.equal(created.status, 201);
    assert.equal((await bob.post('/mail/labels', { name: `Trips ${run}` })).status, 409);
    const labelId = created.data.label.id;

    const id = (await bob.get('/mail/messages?view=INBOX')).data.items[0].id;
    await bob.post('/mail/messages/bulk', { ids: [id], action: 'addLabel', labelId });
    const filtered = await bob.get(`/mail/messages?view=LABEL&labelId=${labelId}`);
    assert.equal(filtered.data.total, 1);
    assert.equal(filtered.data.items[0].labels[0].name, `Trips ${run}`);

    // Another user's label cannot be used.
    const foreign = (await alice.get('/mail/summary')).data.labels[0].id;
    assert.equal((await bob.post('/mail/messages/bulk', { ids: [id], action: 'addLabel', labelId: foreign })).status, 404);

    assert.equal((await bob.del(`/mail/labels/${labelId}`)).status, 200);
    assert.equal((await bob.get(`/mail/messages?view=LABEL&labelId=${labelId}`)).data.total, 0);
  });

  test('search finds messages by text, sender and attachment', async () => {
    const q = (qs) => alice.get(`/mail/messages?view=ALL&${qs}`);
    assert.ok((await q(`q=${encodeURIComponent('Quarterly report ' + run)}`)).data.total >= 1);
    assert.ok((await q('q=welcome')).data.total >= 1, 'matches the body text');
    assert.ok((await q(`to=${encodeURIComponent(bobAddress.split('@')[0])}`)).data.total >= 1);
    assert.equal((await q('hasAttachment=true')).data.items.every((m) => m.hasAttachments), true);
    assert.equal((await q('q=zzzz-no-match-zzzz')).data.total, 0);
  });

  test('notifications list new mail and clear when seen', async () => {
    await alice.post('/mail/messages/send', { to: [bobAddress], subject: `Ping ${run}`, html: '<p>ping</p>' });
    const before = (await bob.get('/mail/notifications')).data;
    assert.equal(before.hasNew, true);
    assert.ok(before.items.some((n) => n.detail === `Ping ${run}`));
    await bob.post('/mail/notifications/seen');
    assert.equal((await bob.get('/mail/notifications')).data.hasNew, false);
  });

  test('profile, signature and password changes', async () => {
    assert.equal((await alice.patch('/account/profile', { displayName: 'Alice Renamed' })).status, 200);
    assert.equal((await alice.put('/account/signature', { signature: 'Best,\nAlice' })).status, 200);
    assert.equal((await alice.get('/auth/me')).data.user.signature, 'Best,\nAlice');

    const other = await signedIn(aliceAddress, PASSWORD);
    assert.equal((await alice.post('/account/password', { currentPassword: 'nope', newPassword: 'N3w!Passw0rd#' })).status, 400);
    assert.equal((await alice.post('/account/password', { currentPassword: PASSWORD, newPassword: 'weak' })).status, 400);
    assert.equal((await alice.post('/account/password', { currentPassword: PASSWORD, newPassword: 'N3w!Passw0rd#' })).status, 200);

    assert.equal((await alice.get('/auth/me')).status, 200, 'this device stays signed in');
    assert.equal((await other.get('/auth/me')).status, 401, 'other devices are signed out');
    assert.equal((await makeClient().login(aliceAddress, PASSWORD)).status, 401);
    assert.equal((await makeClient().login(aliceAddress, 'N3w!Passw0rd#')).status, 200);
  });
});
