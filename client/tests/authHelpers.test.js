import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatSupabaseAuthError,
  isEmailNotConfirmedError,
  isEmailRateLimitError,
  persistEmailCooldown,
  readEmailCooldownSeconds,
} from '../src/utils/authHelpers.js';

test('formatSupabaseAuthError translates email rate limit errors clearly without leaking internals', () => {
  const err429 = { status: 429, code: 'over_email_send_rate_limit', message: 'email rate limit exceeded' };
  assert.equal(isEmailRateLimitError(err429), true);
  const formatted = formatSupabaseAuthError(err429);
  assert.ok(formatted.includes('email rate limit reached'));
  assert.ok(formatted.includes('Existing confirmed users can still sign in normally'));

  assert.equal(isEmailRateLimitError({ code: 'over_request_rate_limit', message: 'Too many requests' }), true);
});

test('formatSupabaseAuthError translates unconfirmed email errors and invalid credentials', () => {
  const unconfirmed = { code: 'email_not_confirmed', message: 'Email not confirmed' };
  assert.equal(isEmailNotConfirmedError(unconfirmed), true);
  assert.ok(formatSupabaseAuthError(unconfirmed).includes('Resend Confirmation Email'));

  const badCreds = { message: 'Invalid login credentials' };
  assert.ok(formatSupabaseAuthError(badCreds).includes('Incorrect email or password'));
});

test('email cooldown helpers persist and expire safely without throwing in Node', () => {
  assert.equal(readEmailCooldownSeconds(null), 0);
  const store = new Map();
  const mockStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };

  assert.equal(persistEmailCooldown(60, mockStorage), 60);
  const remaining = readEmailCooldownSeconds(mockStorage);
  assert.ok(remaining >= 59 && remaining <= 60);
});
