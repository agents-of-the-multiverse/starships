// Who may embed the editor (web/hosts.js, web/hosts.json): node --test test/hosts.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { originOf, hostPattern, matches, allowedHosts, isHost } from '../web/hosts.js';

const config = JSON.parse(readFileSync(new URL('../web/hosts.json', import.meta.url), 'utf8'));
const OWN = 'https://starships.ofthemultiverse.org';

test('origins: only http(s), without path; bad entries are left out', () => {
  assert.equal(originOf('https://agents.ofthemultiverse.org/party/1?x'), 'https://agents.ofthemultiverse.org');
  assert.equal(originOf('javascript:alert(1)'), null);
  assert.equal(originOf('data:text/html,x'), null);
  assert.equal(originOf('not a url'), null);
  assert.equal(hostPattern('https://example.org/'), 'https://example.org');
  assert.equal(hostPattern('https://example.org/path'), null);
  assert.equal(hostPattern('https://*.example.org'), 'https://*.example.org');
  assert.equal(hostPattern('https://*.*.example.org'), null);
  assert.equal(hostPattern('*'), null);
  assert.equal(hostPattern('https://example.org:*'), null);
  assert.equal(hostPattern(42), null);
});

test('a * stands for one part of a host name, never a dot or another domain', () => {
  const p = 'https://*--charsheet-demo.netlify.app';
  assert.ok(matches(p, 'https://deploy-preview-12--charsheet-demo.netlify.app'));
  assert.ok(!matches(p, 'https://a.b--charsheet-demo.netlify.app'));
  assert.ok(!matches(p, 'https://x--charsheet-demo.netlify.app.evil.org'));
  assert.ok(!matches(p, 'http://x--charsheet-demo.netlify.app'));
  assert.ok(matches('https://*.example.org', 'https://www.example.org'));
  assert.ok(!matches('https://*.example.org', 'https://example.org'));
});

test('hosts.json: AOTM and its dev origins are allowed, the page itself too; OpenBastion only as an example', () => {
  const { hosts, target, refused } = allowedHosts(config, OWN, null);
  assert.equal(target, '*');
  assert.equal(refused, null);
  for (const o of [OWN, 'https://agents.ofthemultiverse.org', 'http://localhost:4200', 'https://deploy-preview-3--charsheet-demo.netlify.app']) assert.ok(isHost(hosts, o), o);
  assert.ok(!isHost(hosts, 'https://www.fantasymaps.org'), 'the OpenBastion line is an example, not a host');
  assert.ok(!isHost(hosts, 'https://evil.example'));
  assert.ok(Array.isArray(config.examples) && config.examples.length);
});

test('?host= narrows to one allowed host, and a host not allowed gets no one', () => {
  const one = allowedHosts(config, OWN, 'https://agents.ofthemultiverse.org');
  assert.deepEqual(one.hosts, ['https://agents.ofthemultiverse.org']);
  assert.equal(one.target, 'https://agents.ofthemultiverse.org');
  assert.ok(!isHost(one.hosts, OWN));
  const bad = allowedHosts(config, OWN, 'https://evil.example');
  assert.deepEqual(bad.hosts, []);
  assert.equal(bad.target, null);
  assert.equal(bad.refused, 'https://evil.example');
  assert.deepEqual(allowedHosts(config, OWN, 'javascript:alert(1)').hosts, []);
});

test('no hosts.json (or a broken one): the page’s own origin only', () => {
  assert.deepEqual(allowedHosts(null, OWN).hosts, [OWN]);
  assert.deepEqual(allowedHosts({ hosts: 'nope' }, OWN).hosts, [OWN]);
  assert.deepEqual(allowedHosts({ hosts: [null, 3, 'ftp://x.org'] }, 'null').hosts, []);
});
