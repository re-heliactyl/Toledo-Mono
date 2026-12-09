export const economyKey = (...rest: (string | number)[]) => ['pwa', 'economy', ...rest];

export const walletKey = economyKey('wallet');
export const transactionsKey = economyKey('transactions');
export const packsKey = economyKey('packs');
