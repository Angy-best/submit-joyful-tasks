// Suggested wallet top-up amounts. Users may also enter any amount within the
// administrator's configured minimum and maximum.
export const TOPUP_AMOUNTS = [5, 10, 25, 50, 100, 250, 500, 750, 1000] as const;

export const TOPUP_CURRENCY = "USD";

export type FlutterwaveConfig = {
  secret_hash?: string;
  links?: Record<string, string>;
};

export function makeFundingId() {
  return `FND-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}
