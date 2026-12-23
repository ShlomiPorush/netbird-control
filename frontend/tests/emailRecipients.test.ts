import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addRecipient, INVALID_EMAIL_TEXT, isPlausibleEmail, recipientsText, sameRecipients } from '../src/lib/emailRecipients.ts';

test('recipients follow the server rule for a plausible address', () => {
  for (const ok of ['ops@example.com', 'a@b.co', 'first.last+tag@sub.example.org']) assert.equal(isPlausibleEmail(ok), true, ok);
  for (const bad of ['', 'ops', 'ops@', '@example.com', 'ops@example', 'ops@example.', 'ops@.com', 'a b@example.com', 'a@b@c.com', 42, `${'a'.repeat(250)}@b.co`]) {
    assert.equal(isPlausibleEmail(bad), false, String(bad));
  }
});

test('an address becomes a recipient only when it is valid, and only once whatever its case', () => {
  assert.deepEqual(addRecipient([], ' Ops@Example.com '), { emails: ['ops@example.com'], error: '' });
  assert.deepEqual(addRecipient(['ops@example.com'], 'OPS@example.com'), { emails: ['ops@example.com'], error: '' });
  assert.deepEqual(addRecipient(['ops@example.com'], 'not-an-email'), { emails: ['ops@example.com'], error: INVALID_EMAIL_TEXT });
  assert.deepEqual(addRecipient([], '   '), { emails: [], error: '' });
});

test('a recipient list reads as a count', () => {
  assert.equal(recipientsText([]), 'No recipients');
  assert.equal(recipientsText(['a@b.co']), '1 recipient');
  assert.equal(recipientsText(['a@b.co', 'c@d.co']), '2 recipients');
});

test('two recipient lists are the same only in the same order', () => {
  assert.equal(sameRecipients(['a@b.co'], ['a@b.co']), true);
  assert.equal(sameRecipients(['a@b.co', 'c@d.co'], ['c@d.co', 'a@b.co']), false);
  assert.equal(sameRecipients([], ['a@b.co']), false);
});
