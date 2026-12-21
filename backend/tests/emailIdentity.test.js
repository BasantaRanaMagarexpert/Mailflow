import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildAddress,
  isAddressInDomain,
  isReservedUsername,
  isValidUsername,
} from '../src/utils/emailIdentity.js';

test('accepts only the configured MailFlow domain', () => {
  assert.equal(isAddressInDomain('basanta@mailflow.com', 'mailflow.com'), true);
  assert.equal(isAddressInDomain('  Admin@MailFlow.com ', 'mailflow.com'), true);
  assert.equal(isAddressInDomain('user@gmail.com', 'mailflow.com'), false);
  assert.equal(isAddressInDomain('user@yahoo.com', 'mailflow.com'), false);
  assert.equal(isAddressInDomain('user@outlook.com', 'mailflow.com'), false);
});

test('rejects look-alike domains', () => {
  assert.equal(isAddressInDomain('user@mailflow.com.evil.com', 'mailflow.com'), false);
  assert.equal(isAddressInDomain('user@evilmailflow.com', 'mailflow.com'), false);
  assert.equal(isAddressInDomain('user@sub.mailflow.com', 'mailflow.com'), false);
  assert.equal(isAddressInDomain('@mailflow.com', 'mailflow.com'), false);
});

test('validates usernames', () => {
  for (const ok of ['basanta', 'support.lead', 'a-b_c9', 'user123']) assert.equal(isValidUsername(ok), true, ok);
  for (const bad of ['ab', '.start', 'end.', 'a..b', 'has space', 'UPPER', 'x'.repeat(33), 'a@b']) {
    assert.equal(isValidUsername(bad), false, bad);
  }
});

test('reserved usernames are blocked', () => {
  assert.equal(isReservedUsername('postmaster'), true);
  assert.equal(isReservedUsername('support'), false);
});

test('builds lowercase addresses', () => {
  assert.equal(buildAddress('Support.Lead', 'MailFlow.com'), 'support.lead@mailflow.com');
});
