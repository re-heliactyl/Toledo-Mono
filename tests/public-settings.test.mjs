import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCachedPublicSettings, parsePublicSettings } from '../src/lib/publicSettings.ts';

const settings = {
  name: 'Toledo',
  logo: '/logo.svg',
  skyport: 'https://panel.example.test',
  panelUrl: 'https://panel.example.test',
  pterodactyl: 'https://panel.example.test',
  features: {
    coinTransfer: true,
    boosts: true,
    staking: false,
    desktopApp: true,
    christmasEffects: false,
    adventCalendar: false,
    godPackVpnAccess: false,
    tickets: true,
  },
  desktopApp: { enabled: true, updaterUrl: '' },
};

test('accepts settings without optional fields and preserves disabled features', () => {
  assert.equal(parsePublicSettings(settings), settings);
  assert.deepEqual(parseCachedPublicSettings(JSON.stringify(settings)), settings);
  assert.equal(parsePublicSettings(settings).features.staking, false);
});

test('preserves provider extensions and future boolean feature flags', () => {
  const extended = {
    ...settings,
    domain: 'https://dashboard.example.test',
    console: '/dashboard',
    tos: '/terms',
    features: { ...settings.features, futureFeature: false },
    desktopApp: { ...settings.desktopApp, channel: 'stable' },
  };
  assert.deepEqual(parseCachedPublicSettings(JSON.stringify(extended)), extended);
});

test('rejects broken, partial and wrongly typed cached settings', () => {
  for (const cached of [null, '', '{', 'null', '[]', 'false', '"Toledo"', '{}', '{"name":"Old instance"}']) {
    assert.equal(parseCachedPublicSettings(cached), undefined);
  }
});

test('rejects invalid API fields without coercing flags or mutating input', () => {
  for (const key of Object.keys(settings)) {
    const incomplete = { ...settings };
    delete incomplete[key];
    assert.equal(parsePublicSettings(incomplete), undefined, `Missing ${key}`);
  }
  for (const key of Object.keys(settings.features)) {
    const features = { ...settings.features };
    delete features[key];
    assert.equal(parsePublicSettings({ ...settings, features }), undefined, `Missing feature ${key}`);
  }
  for (const invalid of [
    { ...settings, name: {} },
    { ...settings, logo: null },
    { ...settings, domain: 123 },
    { ...settings, console: [] },
    { ...settings, features: null },
    { ...settings, features: [] },
    { ...settings, features: { ...settings.features, staking: 'false' } },
    { ...settings, features: { ...settings.features, futureFeature: 'true' } },
    { ...settings, desktopApp: { enabled: true } },
    { ...settings, desktopApp: { ...settings.desktopApp, enabled: 1 } },
    { ...settings, desktopApp: { ...settings.desktopApp, updaterUrl: false } },
  ]) {
    const before = JSON.stringify(invalid);
    assert.equal(parsePublicSettings(invalid), undefined);
    assert.equal(parseCachedPublicSettings(JSON.stringify(invalid)), undefined);
    assert.equal(JSON.stringify(invalid), before);
  }
});
