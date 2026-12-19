export type AdBlockNoticeContext = 'afk' | 'servers' | 'servers_gate';

export interface AdsExemptionsSummary {
  exemptPacks: string[];
  exemptAutoRenew: boolean;
}

export interface AdBlockPromoPack {
  type: 'upgraded_pack' | 'god_pack';
  title: string;
  subtitle: string;
  webTo: string;
  pwaTo: string;
}

export interface AdBlockPromoInfo {
  packs: AdBlockPromoPack[];
  autoRenewExempt: boolean;
}

const DEFAULT_PROMO_EXEMPTIONS: AdsExemptionsSummary = {
  exemptPacks: ['god_pack', 'upgraded_pack'],
  exemptAutoRenew: false,
};

const UPGRADED_PACK_PROMO: AdBlockPromoPack = {
  type: 'upgraded_pack',
  title: 'Upgraded Pack',
  subtitle: 'Ad-free · 1.5× AFK coins & resources',
  webTo: '/coins/store?highlight=upgraded_pack',
  pwaTo: '/store?tab=packs',
};

const GOD_PACK_PROMO: AdBlockPromoPack = {
  type: 'god_pack',
  title: 'God Pack',
  subtitle: 'Ad-free · All perks + exclusive nodes & games',
  webTo: '/coins/store?highlight=god_pack',
  pwaTo: '/store?tab=packs',
};

export function getAdBlockPromoInfo(
  exemptions?: AdsExemptionsSummary | null,
): AdBlockPromoInfo {
  // Fall back to Toledo's default exempt packs when `/api/ads/config` could not
  // load (e.g. blocked by an ad blocker). When the server responded, strictly
  // honor the operator's configured exemptions.
  const effective = exemptions ?? DEFAULT_PROMO_EXEMPTIONS;
  const normalizedPacks = new Set(
    (effective.exemptPacks ?? []).map((pack) => pack.trim().toLowerCase()),
  );

  const packs: AdBlockPromoPack[] = [];
  if (normalizedPacks.has('upgraded_pack')) {
    packs.push(UPGRADED_PACK_PROMO);
  }
  if (normalizedPacks.has('god_pack')) {
    packs.push(GOD_PACK_PROMO);
  }

  return {
    packs,
    autoRenewExempt: Boolean(
      effective.exemptAutoRenew || normalizedPacks.has('auto_renew'),
    ),
  };
}

export function formatAdBlockDescription(
  context: AdBlockNoticeContext,
  exemptions?: AdsExemptionsSummary | null,
  showUpgradeCta = true,
): string {
  const isServersGate = context === 'servers_gate';
  const isServers = context === 'servers' || isServersGate;

  if (!showUpgradeCta) {
    if (isServersGate) {
      return 'An ad blocker was detected on this device. Non-intrusive ads help keep free servers online — disable your ad blocker and return to Home or Servers to verify and access your servers.';
    }
    if (isServers) {
      return 'An ad blocker was detected on this page. Non-intrusive ads help keep free servers online — disable your ad blocker here to view and manage your servers.';
    }
    return 'An ad blocker was detected on this page. Non-intrusive ads on the AFK page help fund free servers — disable your ad blocker here to resume earning coins.';
  }

  const baseMessage = isServersGate
    ? 'An ad blocker was detected on this device. Disable your ad blocker and return to Home or Servers to verify'
    : isServers
      ? 'An ad blocker was detected on this page. Disable your ad blocker here to view and manage your servers'
      : 'An ad blocker was detected on this page. Disable your ad blocker here to resume earning coins';

  const { packs, autoRenewExempt } = getAdBlockPromoInfo(exemptions);
  const benefit = isServers
    ? 'to browse ad-free with no interruptions'
    : 'to remove all ads and earn without interruptions';

  if (packs.length === 2) {
    return `${baseMessage}, or get the Upgraded Pack or God Pack ${benefit}.`;
  }
  if (packs.length === 1) {
    return `${baseMessage}, or get the ${packs[0].title} ${benefit}.`;
  }
  if (autoRenewExempt) {
    return `${baseMessage}, or enable Auto Renew ${benefit}.`;
  }

  return formatAdBlockDescription(context, exemptions, false);
}
