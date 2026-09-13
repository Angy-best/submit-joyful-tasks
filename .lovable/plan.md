# Task pricing, upload progress, and delivery settings

## Pricing and uploads
- Give each task exactly one authoritative calculation field. Optional uploads never increase the quantity or price.
- Respect the selected source: input text, length, uploaded document pages, audio, video, or a service-specific selection.
- Replace the upload-only tag with Uploading, a progress bar, and a real transfer percentage. Keep payment unavailable until uploads and price checks finish.

## Requested service changes
- **Website Copywriting:** add a required Page multi-selection directly after Brief Description. Include Home, About, Services, Pricing, Contact, and Product page options. Allow users to edit option names and add custom pages. Charge $50 and allow 3 delivery days per selected page.
- **Content Strategy Planning:** charge $120 and allow 5 delivery days per selected month, for 1 through 6 months.
- **Brand Identity Design:** remove Number of designs and retain its single-project quantity.
- **Onboarding Documents:** calculate price from the required document’s uploaded pages only. Delivery is 4 days for 1–10 pages, 6 for 11–20, 9 for 21–30, then 3 more days per additional ten pages, up to 200 pages.

## Admin delivery controls
- Add Fixed, Dynamic, and Special delivery modes to each service editor.
- Fixed: set delivery days.
- Dynamic: editable quantity ranges and delivery days, with add/remove controls and a maximum order size.
- Special: editable selection-based rules, initially populated for Content Strategy Planning and Website Copywriting.
- Add a unit dropdown including words, pages, minutes, uploaded pages, slides, emails, designs, and design concepts.
- Populate current service delivery rules without changing other existing prices.

## Technical details
- Store the single pricing source and delivery configuration with each service and validate admin inputs.
- Use shared quantity and delivery rules for checkout and server-side order creation, so charged totals and promised dates agree.
- Preserve attachment metadata but count only the configured pricing attachment; validate required selections before accepting orders.
- Apply schema additions through a database migration and update existing service settings separately.

## Verification
- Confirm a one-minute Video Summaries upload retains its price after optional audio is added, replaced, or removed.
- Test pricing-source isolation across text, length, page, audio, and video services.
- Check upload progress and disabled payment during transfer or invalid metadata.
- Verify Website Copywriting selections and custom pages, all six strategy plans, Brand Identity, and Onboarding boundaries through 200 pages.
- Verify delivery settings persist and checkout matches server totals and dates.
