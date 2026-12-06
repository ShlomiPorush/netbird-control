import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isIPv6, isValidCidr, isValidIp, singleAddressOf, toCidr, wrapIPv6 } from '../src/lib/cidr.ts';

test('every address and range NetBird accepts is valid', () => {
  for (const ip of ['10.0.0.1', '0.0.0.0', '255.255.255.255', '2001:db8::1', '::1', '::', 'fe80::1:2:3:4', '::ffff:192.168.1.1', ' 192.168.1.5 ']) {
    assert.equal(isValidIp(ip), true, ip);
  }
  for (const cidr of ['10.0.0.0/8', '192.168.1.5/32', '0.0.0.0/0', '2001:db8::/32', '2001:db8::1/128', '::/0']) {
    assert.equal(isValidCidr(cidr), true, cidr);
  }
});

test('text that is not an address or a range is refused', () => {
  for (const bad of ['', 'abc', '256.1.1.1', '10.0.0', '10.0.0.1.2', '01.2.3.4', '2001:db8:::1', '1:2:3:4:5:6:7:8:9', 'gggg::1', '10.0.0.1/24', 'example.com']) {
    assert.equal(isValidIp(bad), false, bad);
  }
  for (const bad of ['10.0.0.0/33', '2001:db8::/129', '10.0.0.1', '10.0.0.0/', '/24', '10.0.0.0/8/8', 'host/24']) {
    assert.equal(isValidCidr(bad), false, bad);
  }
});

test('the IPv6 check tells the families apart', () => {
  assert.equal(isIPv6('2001:db8::1'), true);
  assert.equal(isIPv6('10.0.0.1'), false);
  assert.equal(isIPv6('example.com'), false);
});

test('a single address becomes a CIDR of its own family, a range stays as received', () => {
  assert.equal(toCidr('10.0.0.1'), '10.0.0.1/32');
  assert.equal(toCidr(' 2001:db8::1 '), '2001:db8::1/128');
  assert.equal(toCidr('2001:db8::/32'), '2001:db8::/32');
  assert.equal(toCidr('10.0.0.0/8'), '10.0.0.0/8');
});

test('only a one-address CIDR of the right family reads back as a single address', () => {
  assert.equal(singleAddressOf('10.0.0.1/32'), '10.0.0.1');
  assert.equal(singleAddressOf('2001:db8::1/128'), '2001:db8::1');
  assert.equal(singleAddressOf('2001:db8::/32'), null);
  assert.equal(singleAddressOf('10.0.0.0/8'), null);
  assert.equal(singleAddressOf('10.0.0.1'), null);
  assert.equal(singleAddressOf('10.0.0.1/128'), null);
});

test('an IPv6 address is wrapped in brackets, anything else is left as is', () => {
  assert.equal(wrapIPv6('2001:db8::1'), '[2001:db8::1]');
  assert.equal(wrapIPv6('10.0.0.1'), '10.0.0.1');
  assert.equal(wrapIPv6('app.internal'), 'app.internal');
});
