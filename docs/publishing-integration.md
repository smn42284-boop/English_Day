# THRIVE publishing and Outlook integration

## Current frontend boundary
The shared in-memory provider and replaceable `src/services/thrive-api.ts` adapter remain the prototype boundary. No authentication, database, email delivery, or scheduler is implemented in the browser. Only theme preference is saved locally. Reloading resets learning mutations. Scheduled entries are intentionally never auto-published by a browser timer.

The editor sends `status`, Myanmar-local `date`, and UTC `scheduledAt`/`publishedAt`. Each create has a new content ID; multiple words and phrases may share any date or time. Drafts and scheduled entries are excluded from employee views, comments pages, and the TV.

## Node.js REST contract
Use Microsoft Entra ID bearer authentication and server-side authorization on all employee/admin endpoints; admin capabilities in the prototype are not security controls.

- `GET /api/content?status=Published&category=WOD&search=...&favorite=true`: published entries ordered by publication instant descending. Server must not leak drafts/schedules to employees.
- `GET /api/content/:id`: original published entry for deep links.
- `POST /api/admin/content`: create a distinct ID and save a draft, immediate publication, or schedule.
- `PATCH /api/admin/content/:id`: update fields or scheduled instant; editing published text does not create a new publication notification.
- `POST /api/admin/content/:id/publish`: publish now after authorization, atomically record `publishedAt` and publication event.
- `DELETE /api/admin/content/:id`: remove content and associated relationships.
- `GET/POST /api/content/:id/comments`: isolate by content ID. Validate required target on server. A rejected sentence returns HTTP 422 `{ message: "Your sentence doesn't include the word or phrase. Please try again." }`; never append a successful comment until the request succeeds.
- `PUT/DELETE /api/content/:id/favorite` and `PUT/DELETE /api/content/:id/like`: relationships scoped to the authenticated employee.
- `PUT/DELETE /api/comments/:id/like`: heart reactions only.
- `PATCH /api/admin/comments/:id` with hidden boolean and `DELETE /api/admin/comments/:id`: moderation, never employee text editing.
- `GET /api/display`: public, sanitized published content, approved display names/departments/images only, no private directory identifiers or contact information. Preserve last successful payload on error and retry on reconnection.

## Automatic scheduling
An Azure timer-triggered worker or equivalent backend job claims due Scheduled rows in Cosmos DB using conditional writes. Store the selected time as UTC and render in Asia/Yangon (UTC+06:30). Publish and enqueue a `content.published` outbox event atomically (transactional batch within the chosen partition, or an equivalent durable change-feed pattern). Changed/cancelled schedules must not produce stale events. Jobs retry safely; no employee browser is needed.

## Company-wide Outlook delivery
1. Use an administrator-approved Microsoft Entra application with application authentication; keep its certificate/secret only in backend secret storage. Use Microsoft Graph application `Mail.Send` with admin consent and restrict its mailbox access to an approved sender mailbox. Any directory access requires separately approved least-privilege Graph permissions.
2. Recipient source is the approved employee distribution list or company directory, never a frontend list and no opt-in subscription step. Sender mailbox, recipient source, deployed HTTPS origin, and administrator consent must be supplied by the company.
3. Consume only actual `content.published` events: immediate publication or successful scheduled transition. Scheduling, draft saves, and ordinary published edits do not send.
4. Use the event idempotency key from `publicationNotificationEvent` and a durable outbox delivery ledger. Claim each event conditionally; record provider responses and retry failures with backoff. Graph sendMail does not provide an exactly-once guarantee: reconcile uncertain attempts rather than blindly resending; an accepted Graph request is not proof of final delivery.
5. `renderOutlookNotification` supplies subject, plain text, and branded HTML, including deployed logo, word/phrase, WOD-only pronunciation/part of speech, definition/meaning, original example, date, and OPEN THRIVE link to `/posts/:id`. Pass the approved brand palette and deployed HTTPS origin. Never include private tokens in email URLs.
6. Return notification state separately (`pending`, `accepted`, `failed`); never let the frontend claim delivery on a successful local save. The prototype sends no emails.

Power Automate is an alternative consumer of the same secured, idempotent publication event when preferred by the company's Microsoft 365 environment. Do not implement both consumers sending the same event.

## Public TV display connection
Set the build-time public configuration `VITE_THRIVE_DISPLAY_API_URL` to the approved HTTPS display endpoint (or same-origin public path). It must be a sanitized public endpoint, not a privileged endpoint or a URL containing credentials. Allow the deployed frontend origin through CORS. Leave it unset for explicitly labeled prototype data. The browser validates responses, polls every 30 seconds, retries on reconnection, shows loading/failure state, and retains the last successful snapshot; a failed live request never falls back to sample figures.

Return `{ posts: LearningContent[], comments: CommunityComment[], stats: { participants: number, expressions: number, reactions: number }, updatedAt: ISO8601 }`. Counts must be nonnegative integers computed by the backend, not sums of frontend estimates. `participants` counts distinct approved participating employee IDs, `expressions` counts approved comments on published content, and `reactions` counts actual active post/comment heart relationships under the same scope. `updatedAt` is the backend snapshot timestamp. Only public-approved display identity fields may enter comments; never include emails, tokens, or private directory identifiers. The frontend defensively removes hidden comments and unpublished content. Production posts/comments should supply neutral `liked` and `favorite` booleans; a public TV is not an employee session.

Prototype counts reflect the visible sample records and are labeled sample data; sample participant deduplication uses names/departments only because the prototype has no employee identity system. This is not a production identity rule.

The Community Wall measures actual text against available screen space, widens cards before splitting, preserves every whitespace/word in consecutive parts, and uses adaptive 8–30 second durations. All parts refer to a single original comment record; no records or employee text are changed. Highest likes and then recency determine ordering. Extremely long unbroken tokens remain whole and wrap visually.

Existing-entry edits retain Draft, Published, or Archived status. Scheduled edits can update their date/time while remaining Scheduled. They do not create publication events. The Activities Publish action and Add New workflow remain the explicit publication boundaries.
