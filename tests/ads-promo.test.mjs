import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  formatAdBlockDescription,
  getAdBlockPromoInfo,
} from '../src/components/ads/adBlockPromo.ts';

test('defaults to promoting Upgraded Pack and God Pack when exemptions are unavailable', () => {
  const info = getAdBlockPromoInfo(undefined);
  assert.deepEqual(
    info.packs.map((pack) => pack.type),
    ['upgraded_pack', 'god_pack'],
  );
  assert.equal(info.packs[0].webTo, '/coins/store?highlight=upgraded_pack');
  assert.equal(info.packs[1].webTo, '/coins/store?highlight=god_pack');
  assert.equal(info.packs[0].pwaTo, '/store?tab=packs');
  assert.equal(info.packs[1].pwaTo, '/store?tab=packs');
  assert.equal(info.autoRenewExempt, false);

  for (const context of ['afk', 'servers', 'servers_gate']) {
    const description = formatAdBlockDescription(context, undefined, true);
    assert.match(description, /Upgraded Pack/);
    assert.match(description, /God Pack/);
  }
});

test('honors operator-configured exemptions and hides promo copy when disabled', () => {
  const godOnly = getAdBlockPromoInfo({ exemptPacks: ['  GOD_PACK '], exemptAutoRenew: false });
  assert.deepEqual(
    godOnly.packs.map((pack) => pack.type),
    ['god_pack'],
  );
  assert.match(formatAdBlockDescription('servers', { exemptPacks: ['god_pack'], exemptAutoRenew: false }, true), /God Pack/);
  assert.doesNotMatch(formatAdBlockDescription('servers', { exemptPacks: ['god_pack'], exemptAutoRenew: false }, true), /Upgraded Pack/);

  const upgradedOnly = getAdBlockPromoInfo({ exemptPacks: ['upgraded_pack'], exemptAutoRenew: false });
  assert.deepEqual(
    upgradedOnly.packs.map((pack) => pack.type),
    ['upgraded_pack'],
  );

  const autoOnly = getAdBlockPromoInfo({ exemptPacks: [], exemptAutoRenew: true });
  assert.deepEqual(autoOnly.packs, []);
  assert.equal(autoOnly.autoRenewExempt, true);
  assert.match(formatAdBlockDescription('afk', { exemptPacks: [], exemptAutoRenew: true }, true), /Auto Renew/);

  const none = getAdBlockPromoInfo({ exemptPacks: [], exemptAutoRenew: false });
  assert.deepEqual(none.packs, []);
  assert.equal(none.autoRenewExempt, false);
  assert.doesNotMatch(formatAdBlockDescription('afk', { exemptPacks: [], exemptAutoRenew: false }, true), /Pack|Auto Renew/);

  for (const context of ['afk', 'servers', 'servers_gate']) {
    const hidden = formatAdBlockDescription(context, { exemptPacks: ['god_pack', 'upgraded_pack'], exemptAutoRenew: true }, false);
    assert.doesNotMatch(hidden, /God Pack|Upgraded Pack|Auto Renew/);
  }
});
