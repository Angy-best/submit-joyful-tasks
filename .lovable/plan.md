# Submit Tasks: fixes, new public pages and a blog

This is a large body of work, so it is split into phases you can approve and see one at a time.

## Phase 1: quick corrections (fastest wins)

**Wallet credit code revoke message**
The message a user receives becomes:

```
The wallet credit code 7777 ($20) has been revoked.

Amount removed from your wallet: $8.00
Amount recovered from cancelled orders: $12.00
Total: $20.00
```

**Wallet transaction entry**
The "Funds removed from wallet" entry shows the full total (-$20.00, not -$8.00) and its description reads `Wallet credit code 7777 revoked ($20)`. This applies to future revokes; the message wording of past ones stays as it was sent, but the transaction amount rule is applied going forward.

**Coupon details in the admin panel**
Each coupon row shows: code, discount value (percent or fixed), audience it targets, services it applies to, minimum order amount, usage limit, usage so far, start and expiry dates, and status.

## Phase 2: Flutterwave test mode

Replace the temporary $2 live test with proper test mode: the wallet uses Flutterwave test credentials, so payments are simulated and no real money moves. A clear "Test mode" marker shows in the wallet while it is on, and a switch in admin settings turns it back to live.

Answer to your question: the webhook URL stays exactly the same, and your secret hash stays the same (it is set once per Flutterwave account and covers both modes). What is different is the public and secret API keys: you need the **test** pair from your Flutterwave dashboard. I will ask for them through the secure form when we reach this phase.

## Phase 3: public pages (Home, About, Services, Pricing, Blog, Sign in, Get started)

Top navigation on the landing page gets: Home, About, Services, Pricing, Blog, Sign in, Get started.

**About page** with all twelve sections you listed, in your order: introduction, what Submit Tasks is, why we built it, how it works (01 to 06), who it is for (businesses, entrepreneurs, creators, individuals, startups, freelancers, agencies, brands and companies, founders and executives), what you can submit (pulled live from the real service categories), why Submit Tasks (the six roles plus the five differences), our approach to quality, mission and vision, final call to action, reviews (live, horizontally scrolling, follows the admin showcase list), and the FAQs (live, same source as the landing page).
The "skip the hiring process" message runs through the page. No dashes anywhere in the copy.

**Services page** built automatically from the same categories and services your order page uses, so it updates itself when you add, edit or remove anything. Each category lists its services as cards with the short description and an arrow. Each service opens its own page with a hero banner, what it is, what you can order, pricing, requirements, turnaround, example tasks, the four step how it works, and a call to action.

**Pricing page** using the existing pricing table content.

## Phase 4: Blog

**Public blog**: a list of articles with header image, title and subtitle. Opening one shows the full article with a generated red and white animated header carrying the logo, plus a public line under the title reading for example `6 min read . 1.2k views . September 1st 2026` (views shown as the real count plus 1,000). Share buttons for social networks and copy link.

**Admin blog section** placed after Messages, with:
- A plus button to write an article: title, subtitle, body with the rich editor, links to other articles, header image upload or auto generated header.
- An AI button: you describe what you want in a prompt field and a full article is written for you, keyword focused, with internal links in the middle and a Submit Tasks call to action at the end.
- Auto save at all times, a manual "Save to draft", and a red Publish button top right.

**Article stats (admin only)**: views, shares, unique visitors, click throughs on the calls to action, sign ups that came from the article, country and city breakdown, traffic source, all filterable by day, week, month and year.

## Technical notes

- Categories and services for the About and Services pages read from the same records the order page uses, so there is one source of truth.
- Reviews and FAQs reuse the existing public reader functions, so admin changes flow through everywhere.
- Blog needs new tables for articles and for view/share/click events, with public read for published articles only and admin write.
- Article stats are collected by a small public endpoint that records a view event, with country and city derived from the request.
- AI article writing uses the built in AI gateway, no extra key needed.

## Suggested order

Phase 1, then 2, then 3, then 4. Each phase ships on its own so you can check it before the next starts.
