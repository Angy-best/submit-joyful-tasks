# Task, checkout, wallet, and mobile fixes

## What will change
- Rename the user order attachment section to **Files** and remove its explanatory sentence.
- Keep each task's configured standard delivery under its description, independent of quantity or price calculations. Show calculated delivery in the order summary as **X day delivery** or **X days delivery**.
- Make cancelled orders read-only for both users and administrators. Hide file, message, delivery, and revision actions, and reject closed-order actions on the server.
- Add an optional **User URL** field to the admin message form and send it as the message button destination.
- Add a cancel icon to active task uploads. Cancelling stops the transfer, removes any partial upload, clears progress, and keeps payment inactive.
- Rework filename rows into mobile-safe grids with wrapping filenames and always-visible preview, replace, and delete controls.
- Add the requested Terms and Conditions sentence immediately after the existing final acknowledgement.
- Remove Submit Tasks branding from Flutterwave checkout customization and constrain the checkout presentation to the narrowest supported inline experience. Flutterwave controls its hosted checkout layout, so the app will not claim to override provider UI that the provider does not expose.
- Add name, category, and description search to the public Services page and pricing list while preserving signed-in service search.
- Change the Order Now navigation icon to a circle arrow right.
- Add a custom wallet amount field validated against administrator minimum and maximum settings. Keep preset selectors and add $750 and $1,000.

## Technical details
- Use the service's stored `delivery_days` for the permanent standard label and calculated delivery rules only for the summary and expected date.
- Keep wallet min/max validation on the server as well as in the form. Preset buttons outside configured limits will remain unavailable.
- Abort standard uploads with `AbortController` and resumable uploads through the TUS upload instance, cleaning up storage where possible.
- Add metadata for the public Services route and keep all user-facing copy free of em dashes.

## Verification
- Check task delivery labels before and after changing quantity.
- Check upload cancellation and long filename controls at phone width.
- Check cancelled orders expose no submission controls and reject direct server calls.
- Check message URL delivery, service/pricing search, wallet custom limits, and $750/$1,000 presets.
- Confirm the app builds without errors.
