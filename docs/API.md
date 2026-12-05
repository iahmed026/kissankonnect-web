# REST API

The browser uses same-origin cookies. Mutating requests must supply the configured browser Origin. Error responses use an `error` code and may contain validation field paths. UUIDs identify records. Readable references are used in the UI and PDFs.

| Method | Path | Scope and behavior |
| --- | --- | --- |
| GET | /api/health | Checks accounts schema connectivity and Gemini configuration presence |
| POST | /api/auth/register | Public farmer, buyer and inspector registration. Inspector applications require a qualification photo |
| POST | /api/auth/login | Identifies the account by CNIC and validates the eight-digit password |
| GET / POST | /api/auth/session, /api/auth/logout | Reads the current account or revokes current session |
| POST | /api/auth/language | Stores account language |
| POST | /api/auth/recovery, /api/auth/reset | Requests manual review or redeems a one-time credential |
| GET | /api/profile, /api/profile/photo | Current account details and private profile image |
| POST | /api/profile/marketplace-privacy | Farmer consent controls |
| GET / POST | /api/admin/applications, /api/admin/applications/:id | Administrator reads or decides a pending inspector application |
| GET | /api/admin/applications/:id/qualification | Administrator reads private qualification image |
| GET / POST | /api/admin/accounts, /api/admin/accounts/:id | Administrator searches accounts or suspends, reactivates and revokes sessions |
| GET / POST | /api/admin/recovery, /api/admin/recovery/:id | Administrator reviews password resets and may issue one-time credentials |
| GET | /api/admin/audit | Administrator reads recent audit actions |
| GET / POST | /api/marketplace/settings | Authenticated configuration read and audited admin update |
| GET / POST | /api/crops | Scoped listing search or farmer draft creation |
| GET / POST | /api/crops/:id/draft | Owner reads or updates an eligible draft and starts a new photo inspection revision |
| POST | /api/crops/:id/photos/:stage | Farmer uploads the next JPEG or PNG stage on an owned draft |
| GET | /api/crops/photos/:id, /api/crops/:id/seller-photo | Authorized crop photos and consented seller photo |
| POST | /api/crops/:id/publish, /api/crops/:id/visibility | Farmer publication, pause/resume or protected removal |
| POST | /api/crops/:id/save | Buyer saves or removes a listing bookmark |
| GET / POST | /api/inspections | Scoped jobs or farmer requests an inspection |
| POST | /api/inspections/availability, /api/inspections/:id/action | Inspector updates location or advances own assignment |
| GET / POST | /api/inspections/:id/photos | Authorized evidence list or on-site inspector uploads an image with capture timestamp |
| GET | /api/inspection-photos/:id, /api/crops/:id/report | Authorized evidence or completed report |
| GET / POST | /api/offers, /api/offers/:id | Scoped offers and revision-checked negotiation or reservation changes |
| GET / POST | /api/agreements, /api/agreements/:id/accept | Scoped agreements and two-party identity acknowledgement |
| POST | /api/orders/:id/action | Participant delivery and external payment declarations |
| GET | /api/documents/:kind/:id | Authorized agreement, inspection or receipt PDF |
| GET / POST | /api/messages/:offerId | Participant-only offer conversation |
| GET | /api/notifications/events | Authenticated stream of change signals scoped to the current account |
| GET / POST | /api/notifications, /api/notifications/read | Account notices and mark-all-read |
| GET / POST | /api/disputes, /api/disputes/:id | Scoped disputes and administrator decisions |
| GET / POST | /api/disputes/:id/evidence | Reporter and administrator read private photo evidence. Reporter uploads on an open case |
| GET / POST | /api/reviews, /api/reviews/:kind/:id | Eligible one-time transaction reviews and feedback |
| POST | /api/admin/reviews/:kind/:id | Administrator hides a review with a documented reason |
| POST | /api/assistant | Farmer or buyer Gemini help with structured UI suggestions |

Search `GET /api/crops` by `crop`, `search`, `district`, `minimumKg`, `maximumPriceKg`, `inspected=true`, `saved=true`, `sort`, and `offset`. JSON money and quantity inputs are decimal strings.

Future mobile clients need a client authentication design that preserves the current session and ownership boundaries.

