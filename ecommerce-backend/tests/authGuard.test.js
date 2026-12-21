import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createGuard } from '../middleware/authGuard.js';

const form = {
  email: 'test@example.org',
  name: 'Compte test',
  password: 'exemple-local-123',
};
function call(guard, fields = {}, code = 401) {
  const res = Object.assign(new EventEmitter(), {
    statusCode: code,
    status(n) {
      this.statusCode = n;
      return this;
    },
    set(k, v) {
      this[k] = v;
      return this;
    },
    json() {
      this.emit('finish');
    },
  });
  guard({ body: { ...form, ...fields } }, res, () => res.emit('finish'));
  return res;
}
test('Limite par courriel, puis expiration', () => {
  let t = 0;
  const guard = createGuard(false, () => t);
  for (let i = 0; i < 5; i++) assert.equal(call(guard).statusCode, 401);
  const blocked = call(guard, { email: form.email.toUpperCase() });
  assert.equal(blocked.statusCode, 429);
  assert.equal(blocked['Retry-After'], '60');
  assert.equal(call(guard, { email: 'autre@example.org' }).statusCode, 401);
  t = 60000;
  assert.equal(call(guard).statusCode, 401);
});
test('Succès et erreurs du serveur', () => {
  const guard = createGuard(false);
  for (let i = 0; i < 8; i++)
    assert.equal(call(guard, {}, 500).statusCode, 500);
  for (let i = 0; i < 4; i++) call(guard);
  assert.equal(call(guard, { password: 'ancien' }, 200).statusCode, 200);
  assert.equal(call(guard).statusCode, 401);
});
test('Inscription et validation', () => {
  const guard = createGuard(true);
  for (const fields of [
    { email: [] },
    { email: 'a' },
    { name: ' ' },
    { password: 'ancien' },
    { password: 'é'.repeat(37) },
    { password: {} },
  ])
    assert.equal(call(guard, fields).statusCode, 400);
  for (let i = 0; i < 3; i++)
    assert.equal(call(guard, {}, 409).statusCode, 409);
  assert.equal(call(guard)['Retry-After'], '600');
});
