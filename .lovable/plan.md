# Task upload pricing and service field updates

## Goal
Make file-based pricing reliable and immediate after upload, improve media upload speed and resilience, remove the extra upload explanation, and add the requested service-specific dropdowns and file rules.

## Changes

### Upload and pricing reliability
- Keep only the existing compact `Uploading` tag and remove the sentence beneath it.
- Harden audio and video duration detection for common mobile and desktop formats, including delayed or initially unavailable metadata.
- Run metadata detection alongside the upload, but only mark a priced file complete when its duration or page count is valid.
- If metadata cannot be read, show a clear error and keep the price and payment button inactive instead of accepting the file with a dash.
- Recalculate quantity, subtotal, total, delivery date, and payment readiness immediately when an upload completes, is replaced, or is deleted.
- Preserve strict payment gating: every required field, required upload, required dropdown, calculated price, and policy agreement must be complete.
- Improve large audio, video, and image transfers with resumable/chunked uploading where supported, while retaining a safe standard-upload fallback.

### Upload limits
- Allow up to five files for every optional upload field.
- Also allow up to five files for required upload fields that do not determine price.
- Keep price-determining audio, video, and document upload fields limited to one file so quantity and pricing stay unambiguous.
- Enforce the same limits for add and replace actions.

### Service-specific fields
All new selections will appear after Brief Description and will be included with the submitted task.

- **Content Strategy Planning:** add Plan duration with 1 through 6 month options.
- **Social Media Graphic Design:** add Platform, followed by a Format and dimensions dropdown whose options change for Instagram, Facebook, LinkedIn, Pinterest, X (Twitter), or YouTube. Selecting Custom reveals width and height inputs.
- **Presentation Design:** add Widescreen 16:9, Standard 4:3, or Custom dimensions. Custom reveals pixel inputs.
- **Ebook Formatting:** add the listed standard book sizes or Custom Size.
- **Document Formatting and Design:** add A4, US Letter, A5, US Legal, or Custom Size.
- **Business Card Design:** add US/Canada, UK/Europe, or Custom Size.
- **Tattoo Design:** add Small, Medium, Large, or Custom Size.
- **Social Media Captions & Hashtags:** use a Platform dropdown and a second content format dropdown that updates for the selected platform.
- **Ad Campaign Copy:** use a Platform dropdown and an Ad Format dropdown that updates for the selected platform.

### Labels and dynamic behavior
- For active services in the Art category, label the quantity field `Number of Design Concepts`, except Brand Identity Design and Business Card Design.
- Clear a dependent selection when its parent platform changes, preventing stale or mismatched choices.
- Treat required custom-size inputs as incomplete until valid values are entered.

## Technical details
- Extend the existing service-extra schema to support dependent option lists and conditional custom-size inputs without changing service pricing records.
- Centralize service slug aliases and field rules so active service names such as `businesscarddesign` and `proposal-doc-creation` receive the correct controls.
- Keep upload metadata on each attachment and derive pricing only from validated attachment metadata.
- Use the existing design controls and semantic styles.

## Verification
- Test audio and video uploads, replacements, and deletions on per-minute tasks and confirm the price appears immediately after successful completion.
- Test PDF and Word page-based tasks and confirm page totals and prices update correctly.
- Confirm the payment button cannot activate during upload, with missing metadata, missing required fields, missing dependent selections, or an unchecked policy box.
- Confirm dependent dropdown options and custom-size inputs for every listed service.
- Confirm five-file limits apply only to optional or non-pricing uploads, while pricing uploads remain single-file.
- Check desktop and mobile layouts, then confirm the project builds without errors.
