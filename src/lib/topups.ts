// Fixed wallet top-up amounts, charged through Flutterwave Inline.
// There is deliberately no free-entry amount. Payment flows are rehearsed with
// test mode instead of a small live amount.
export const TOPUP_AMOUNTS = [5, 10, 25, 50, 100, 250, 500] as const;

export const TOPUP_CURRENCY = "USD";

export type FlutterwaveConfig = {
  secret_hash?: string;
  links?: Record<string, string>;
};

export function makeFundingId() {
  return `FND-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}
