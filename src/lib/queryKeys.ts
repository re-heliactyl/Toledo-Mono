export type QueryKeyFilters = Record<string, unknown>;

export const queryKeys = {
  // Global & User State
  state: ['state'] as const,
  settings: ['settings'] as const,
  theme: () => ['theme'] as const,
  adminThemes: () => ['admin', 'themes'] as const,
  user: {
    root: ['user'] as const,
    profile: () => ['user', 'profile'] as const,
    resources: () => ['user', 'resources'] as const,
    notifications: (page = 1) => ['user', 'notifications', page] as const,
    notificationCounts: () => ['user', 'notifications', 'counts'] as const,
    unread: ['notifications-unread'] as const,
    notificationsList: ['notifications'] as const,
  },

  // Servers domain
  servers: {
    all: ['servers'] as const,
    list: () => ['servers', 'list'] as const,
    subusers: () => ['servers', 'subusers'] as const,
    detail: (id: string | number) => ['servers', 'detail', String(id)] as const,
    startup: (id: string | number) => ['servers', 'startup', String(id)] as const,
    minecraft: (id: string | number) => ['servers', 'minecraft', String(id)] as const,
    renewal: (id: string | number) => ['servers', 'renewal', String(id)] as const,
    resources: (id: string | number) => ['servers', 'resources', String(id)] as const,
  },

  // Eggs, Nodes, Locations
  infrastructure: {
    eggs: ['infrastructure', 'eggs'] as const,
    locations: ['infrastructure', 'locations'] as const,
    nodes: ['infrastructure', 'nodes'] as const,
    radar: (id?: string | number | null) => ['infrastructure', 'radar', id ? String(id) : 'all'] as const,
  },

  // Coins, Economy & Billing
  economy: {
    wallet: ['economy', 'wallet'] as const,
    billing: ['economy', 'billing'] as const,
    transactions: (page = 1) => ['economy', 'transactions', page] as const,
    invoices: () => ['economy', 'invoices'] as const,
    store: ['economy', 'store'] as const,
    bundles: ['economy', 'bundles'] as const,
    boostTypes: ['economy', 'boost-types'] as const,
    activeBoosts: ['economy', 'active-boosts'] as const,
    daily: ['economy', 'daily'] as const,
    dailyHistory: () => ['economy', 'daily', 'history'] as const,
    leaderboard: () => ['economy', 'leaderboard'] as const,
    afk: ['economy', 'afk'] as const,
    staking: ['economy', 'staking'] as const,
  },

  // Monetization & Ads
  ads: {
    config: (userId?: string | null) => ['ads', 'config', userId ?? 'anon'] as const,
    lootlabsStatus: ['ads', 'lootlabs', 'status'] as const,
    lootlabsSession: (token: string) => ['ads', 'lootlabs', 'session', token] as const,
  },

  // Tickets & Support
  support: {
    all: ['support'] as const,
    list: (filters: QueryKeyFilters = {}) => ['support', 'list', filters] as const,
    detail: (id: string | number) => ['support', 'detail', String(id)] as const,
    counts: () => ['support', 'counts'] as const,
    stats: () => ['support', 'stats'] as const,
  },

  // Admin domain
  admin: {
    overview: ['admin', 'overview'] as const,
    stats: ['admin', 'stats'] as const,
    backups: ['admin', 'backups'] as const,
    config: ['admin', 'config'] as const,
    reboot: ['admin', 'reboot'] as const,
    users: (filters: QueryKeyFilters = {}) => ['admin', 'users', filters] as const,
    userDetail: (id: string | number) => ['admin', 'users', String(id)] as const,
    allowlist: ['admin', 'allowlist'] as const,
    updater: ['admin', 'updater'] as const,
    updaterStatus: ['admin', 'updater', 'status'] as const,
  },
};
