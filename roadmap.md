## Import ya backup ya 29 Desemba
- [x] Tumia schema kupitia supabase/migrations.
- [x] Pakia rekodi zote 66 za public; hesabu za meza zote 59 zimelingana na backup.
- [x] Thibitisha foreign keys 55, RLS kwenye meza zote 59, na compilation.
- [ ] Akaunti za zamani na picha zinahitaji mapping/faili halisi; usibadilishe owner IDs.

# Current work

## Database backup and errors
- [x] Apply the uploaded public schema and reference permission data safely.
- [x] Verify generated database types and fix remaining compilation errors.
- [x] Check sign-in screen, access isolation and a saved record with a temporary test account.
- [x] Import all 61 historical public records and verify row counts.
- [ ] Connect restored Dikza Shop data to the owner’s 0688129974 sign-in account after the owner registers it; direct Auth account import is refused.
- [ ] Restore original product photos and business logo when the owner supplies their files; the database backup contains only their paths.
- [x] Enable immediate phone/password sign-in without email confirmation with the owner’s explicit approval.


## Settings (selected priority)
- [x] Reuse saved business profile, location management, receipt preview, stock thresholds and notification preferences in clean Settings.
- [x] Verify ownership rules, saving, printing preview and mobile layout.
- [x] Add in-app owner alerts in Settings without external delivery; show device-sync limitations clearly.

## Remaining requested modules (waiting for priority after Settings)
- [ ] Units, brands and customer price groups with checkout integration.
- [ ] Cash-register shifts and cash reconciliation.
- [x] Your Plan & Account, support and confirmed account actions.

## Clean Settings interface
- [x] Remove the raw setting values, resolved scope list and development overlays from Settings.
- [x] Reuse existing profile, branch, receipt, stock and notification forms in six clean groups.
- [x] Add personal profile saving, preferred branch selection and confirmed sign-out actions.
- [x] Verify Settings in the running app, saved changes and mobile layout.
- [x] Connect Help & Support and Upgrade links to the supplied WhatsApp number.
- [x] Add Privacy Policy for BIZZ AUTOMATORS.
- [ ] Version/build awaits the owner’s release details.
- [x] Implement the owner's transaction-reset rules and password-verified account deactivation safeguards.
- [ ] Offline sync/device lists, PIN/biometric lock, translations/themes, optional inventory field visibility and automated WhatsApp/SMS reminders require their own integrations; clearly unavailable, not simulated.
- [x] Verify admin-only transactional reset with exact-word and current-password verification; preserve shop setup/master records and zero product stock (the schema has no separate stock_levels table).
- [x] Verify protected account deactivation with immediate session cleanup using isolated accounts only; retained records are inaccessible, not physically erased.

## Mobile menus
- [x] Finish the mobile menu with expandable existing submenus; checked permitted menus, submenu navigation, active links, closing, 320px/390px phones and unchanged desktop navigation.

## Stock, customers and app settings
- [x] Make stock adjustments atomic and validate counted quantities.
- [x] Record expiring stock batches and show expiry warnings.
- [x] Show customer balances and in-app owner payment reminders (no external delivery).
- [x] Add Help & Support, BIZZ AUTOMATORS privacy policy and device permissions.
- [x] Verify calculation rules, anonymous isolation, migration schema and public / signed-out page shells, permission actions with simulated camera/location and mobile layout.
- [ ] Signed-in batch saves, actual balances and stock adjustments await an authorized account; test account creation was declined.
- [ ] Confirm business-record retention terms before publishing the privacy policy.

## Contextual illustrations
- [x] Create original customer, inventory, records and support illustrations.
- [x] Integrate illustrations in shared empty states, Customers and Help.
- [x] Verify empty-page appearance with empty-response fixtures, existing customer add action, image loading and desktop / phone appearance.

## More page illustrations
- [x] Create new original illustrations for analytics, customer payments and stock expiry.
- [x] Add compact illustrated panels to CRM, Reports, Customer Balances and Expiring Stock; expand shared empty-state illustrations.
- [x] Verify all four illustrated page panels load on desktop and 393px phones with no horizontal overflow; data requests were not validated with a signed-in account.

## Expo mobile parity and offline reliability
- [ ] Install and check official Expo guidance approved by the owner.
- [ ] Align shared native cards, controls, bottom navigation and illustrations with the mobile web template.
- [ ] Fix offline refresh pagination, ordered synchronization failures and completed-draft cash-shift parameters.
- [ ] Add native cached Customers and Customer Balances with owner reminders; preserve pending changes.
- [ ] Make dashboard sales totals available from saved records while offline.
- [ ] Add native Help & Support and Privacy information without requiring the browser.
- [ ] Verify unit rules, Expo compilation/lint and Android bundle; device visual checks require an Android runtime.
- [ ] Complete remaining native CRM marketing, Finance, Tax, Compliance, HR, Reports and Administration workflows. Existing browser links are not offline equivalents; full parity must not be claimed until implemented and exercised.
