// Exercises CSRF, validation and error handling through real HTTP, without a database.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/test';
process.env.SESSION_SECRET = 'x'.repeat(48);
process.env.MAIL_DOMAIN = 'mailflow.com';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';

let server;
let base;
let csrfCookie;
let csrfToken;

before(async () => {
  const { default: express } = await import('express');
  const { default: cookieParser } = await import('cookie-parser');
  const { csrfProtection, issueCsrfToken } = await import('../src/middleware/csrf.js');
  const { validate } = await import('../src/middleware/validate.js');
  const { errorHandler } = await import('../src/middleware/errorHandler.js');
  const { loginBody } = await import('../src/validators/authValidators.js');
  const { createUserBody } = await import('../src/validators/userValidators.js');

  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use(csrfProtection);
  app.get('/csrf', (req, res) => res.json({ csrfToken: issueCsrfToken(req, res) }));
  app.post('/login', validate({ body: loginBody }), (req, res) => res.json(req.validated.body));
  app.post('/users', validate({ body: createUserBody }), (req, res) => res.status(201).json(req.validated.body));
  app.use(errorHandler);

  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}`;

  const response = await fetch(`${base}/csrf`);
  csrfToken = (await response.json()).csrfToken;
  csrfCookie = response.headers.get('set-cookie').split(';')[0];
});

after(() => server?.close());

const post = (path, body, { token = csrfToken, cookie = csrfCookie, origin } = {}) =>
  fetch(`${base}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(cookie && { cookie }),
      ...(token && { 'x-csrf-token': token }),
      ...(origin && { origin }),
    },
    body: JSON.stringify(body),
  });

const validUser = { displayName: 'Maya Rai', username: 'maya.rai', role: 'SUPPORT', password: 'Strong#Pass12' };

test('state-changing requests without a CSRF token are rejected', async () => {
  const response = await post('/login', { email: 'a@mailflow.com', password: 'x' }, { token: null });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error.code, 'CSRF_INVALID');
});

test('requests from another origin are rejected', async () => {
  const response = await post('/login', { email: 'a@mailflow.com', password: 'x' }, { origin: 'https://evil.example' });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error.code, 'CSRF_ORIGIN');
});

test('login refuses external email identities', async () => {
  for (const email of ['user@gmail.com', 'user@yahoo.com', 'user@outlook.com', 'user@mailflow.com.evil.com']) {
    const response = await post('/login', { email, password: 'whatever' });
    assert.equal(response.status, 400, email);
    assert.equal((await response.json()).error.code, 'VALIDATION_ERROR');
  }
});

test('login accepts and normalizes a MailFlow address', async () => {
  const response = await post('/login', { email: '  Admin@MailFlow.com ', password: 'x' });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).email, 'admin@mailflow.com');
});

test('a support account can be requested; SUPER_ADMIN cannot', async () => {
  assert.equal((await post('/users', validUser)).status, 201);
  const escalation = await post('/users', { ...validUser, role: 'SUPER_ADMIN' });
  assert.equal(escalation.status, 400);
});

test('create-user rejects weak passwords, bad and reserved usernames, and extra fields', async () => {
  assert.equal((await post('/users', { ...validUser, password: 'password' })).status, 400);
  assert.equal((await post('/users', { ...validUser, username: 'postmaster' })).status, 400);
  assert.equal((await post('/users', { ...validUser, username: 'bad name' })).status, 400);
  assert.equal((await post('/users', { ...validUser, username: 'someone@gmail.com' })).status, 400);
  assert.equal((await post('/users', { ...validUser, status: 'ACTIVE' })).status, 400);
});
