// Fixed wallet top-up amounts. Every amount maps to a pre-created payment link
// configured by an admin. There is deliberately no free-entry amount.
// $2 is a live test amount used to confirm the payment flow end to end.
export const TOPUP_AMOUNTS = [2, 5, 10, 25, 50, 100, 250, 500] as const;
export const TOPUP_TEST_AMOUNT = 2;

export const TOPUP_CURRENCY = "USD";

export type FlutterwaveConfig = {
  secret_hash?: string;
  links?: Record<string, string>;
};

export function makeFundingId() {
  return `FND-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}
