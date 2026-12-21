import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSIONS,
  getAssignableRoles,
  homePathFor,
  pickPrimaryRole,
} from '../src/config/permissions.js';

test('ADMIN can create SUPPORT and USER accounts but not ADMIN', () => {
  assert.deepEqual(getAssignableRoles(DEFAULT_ROLE_PERMISSIONS.ADMIN), ['SUPPORT', 'USER']);
});

test('SUPER_ADMIN can create ADMIN, SUPPORT and USER accounts', () => {
  assert.deepEqual(getAssignableRoles(DEFAULT_ROLE_PERMISSIONS.SUPER_ADMIN), ['ADMIN', 'SUPPORT', 'USER']);
});

test('SUPPORT and USER cannot assign any role', () => {
  assert.deepEqual(getAssignableRoles(DEFAULT_ROLE_PERMISSIONS.SUPPORT), []);
  assert.deepEqual(getAssignableRoles(DEFAULT_ROLE_PERMISSIONS.USER), []);
});

test('SUPER_ADMIN is never assignable through the API', () => {
  const everything = PERMISSIONS.map((permission) => permission.code);
  assert.ok(!getAssignableRoles(everything).includes('SUPER_ADMIN'));
});

test('support staff cannot inspect private message content by default', () => {
  assert.ok(!DEFAULT_ROLE_PERMISSIONS.SUPPORT.includes('email.content.inspect'));
  assert.ok(!DEFAULT_ROLE_PERMISSIONS.ADMIN.includes('email.content.inspect'));
});

test('every default grant refers to a real permission', () => {
  const known = new Set(PERMISSIONS.map((permission) => permission.code));
  for (const codes of Object.values(DEFAULT_ROLE_PERMISSIONS)) {
    for (const code of codes) assert.ok(known.has(code), `${code} is not in the catalog`);
  }
});

test('role redirects match the specification', () => {
  assert.equal(homePathFor(['SUPER_ADMIN']), '/admin/dashboard');
  assert.equal(homePathFor(['ADMIN']), '/admin/dashboard');
  assert.equal(homePathFor(['SUPPORT']), '/support/dashboard');
  assert.equal(homePathFor(['USER']), '/mail/inbox');
  assert.equal(pickPrimaryRole(['USER', 'ADMIN']), 'ADMIN');
});
