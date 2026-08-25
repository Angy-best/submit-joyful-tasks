export const WELCOME_CATEGORY = "Welcome";

export type WelcomeStep = {
  title: string;
  body: string;
};

export const WELCOME_STEPS: WelcomeStep[] = [
  {
    title: "Welcome to Submit Tasks",
    body: "This quick walkthrough shows you how to get work done here in a few taps. It takes less than a minute.",
  },
  {
    title: "1. Fund your wallet",
    body: "Open Wallet and add funds once. Every order is paid straight from your balance, so there are no payment forms at checkout.",
  },
  {
    title: "2. Order a service",
    body: "Go to Order now, pick a service, fill in the task details and attach any files. The price and delivery time are shown before you confirm.",
  },
  {
    title: "3. Track your orders",
    body: "My orders shows every task with its status: ordered, in progress, delivered or completed. Deliverables appear there for download.",
  },
  {
    title: "4. Revisions and support",
    body: "Not quite right? Request up to three revisions on any completed order. Our team is one message away in Support if you need help.",
  },
];

export const WELCOME_INTRO =
  "Welcome aboard. Tap Continue below for a short walkthrough of how Submit Tasks works, or Skip if you would rather explore on your own.";
