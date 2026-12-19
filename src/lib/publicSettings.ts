import type { components } from './api/schema';

export type PublicSettings = components['schemas']['publicSettingsResponse'];
export type PublicSettingsFeatures = components['schemas']['publicSettingsFeatures'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPublicSettings(value: unknown): value is PublicSettings {
  if (!isRecord(value)) return false;

  for (const key of ['name', 'logo', 'skyport', 'panelUrl', 'pterodactyl']) {
    if (typeof value[key] !== 'string') return false;
  }
  for (const key of ['domain', 'console']) {
    if (value[key] !== undefined && typeof value[key] !== 'string') return false;
  }

  const features = value.features;
  if (!isRecord(features)) return false;
  for (const key of ['coinTransfer', 'boosts', 'staking', 'desktopApp', 'christmasEffects', 'adventCalendar', 'godPackVpnAccess', 'tickets']) {
    if (typeof features[key] !== 'boolean') return false;
  }
  if (!Object.values(features).every((flag) => typeof flag === 'boolean')) return false;

  const desktopApp = value.desktopApp;
  if (!isRecord(desktopApp) || typeof desktopApp.enabled !== 'boolean' || typeof desktopApp.updaterUrl !== 'string') {
    return false;
  }

  return true;
}

export function parsePublicSettings(value: unknown): PublicSettings | undefined {
  return isPublicSettings(value) ? value : undefined;
}

export function parseCachedPublicSettings(serialized: string | null): PublicSettings | undefined {
  if (serialized === null) return undefined;
  try {
    const value: unknown = JSON.parse(serialized);
    return parsePublicSettings(value);
  } catch {
    return undefined;
  }
}
