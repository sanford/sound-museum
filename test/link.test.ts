import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listing, loadable } from '../src/basic.ts';
import { fromLink, isLink, LONGEST_PROGRAM, toLink } from '../src/lib/link.ts';

test('every museum program survives a trip through a link', async () => {
  let longest = 0;
  for (const d of loadable) {
    const code = listing(d), link = await toLink(code);
    assert.match(link, /^#p=[\w-]+$/);
    assert.ok(isLink(link));
    assert.equal(await fromLink(link), code);
    longest = Math.max(longest, link.length);
  }
  assert.ok(longest < 4000, `the longest link is ${longest} letters`);
  assert.equal(await fromLink(await toLink('play("C – é 🎵")')), 'play("C – é 🎵")');
});

test('a damaged or oversized link gives nothing', async () => {
  const link = await toLink('beep(440)\nzap(900, 200)\nboom(2)');
  for (const bad of [link.slice(0, -6), '#p=', '#p=!!!', '#p=AAAA', link.replace('#p=', '#p=zz')]) assert.equal(await fromLink(bad), undefined, bad);
  assert.equal(await fromLink(await toLink('a'.repeat(LONGEST_PROGRAM + 1))), undefined);
  assert.equal(isLink('#stargate/warp'), false);
});
