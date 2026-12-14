# THRIVE Phase 2 — Cosmos DB and API Design

> **Design draft — requires business and architecture confirmation.**
> This document is a proposed design only. It does not create a database,
> connect to Azure, implement API endpoints, or change the frontend.

## 1. Scope and source review

The repository contains no tracked Cosmos DB proposal or ERD. The only
Cosmos-specific tracked item is `backend/src/cosmos/.gitkeep`. The available
backend contract reference is `docs/publishing-integration.md`. This document
therefore refines that reference against the current frontend and backend
scaffold; it cannot confirm conformance with an ERD that is not in the
repository.

Primary implementation references:

- `src/types/thrive.ts`
- `src/components/thrive/provider.tsx`
- `src/services/thrive-api.ts`
- `src/services/publishing.ts`
- `src/services/display-api.ts`
- `docs/publishing-integration.md`
- `backend/src/app.ts`
- `backend/src/config/env.ts`
- `backend/src/middleware/error-handler.ts`
- `backend/src/middleware/validate.ts`

The browser currently holds learning data in root-mounted React state. Mock
content, comments, and illustrative analytics are in frontend services. Theme
preference is the only persistent browser preference. No database or
authentication is connected.

## 2. Architecture overview

Use the existing separate Express 5 / TypeScript backend as the API boundary.
The frontend authenticates with Microsoft Entra ID and sends bearer tokens to
the API. The API validates tokens and roles before accessing Cosmos DB.

Cosmos stores authoritative content, comments, user relationships, employee
profile projection, audit records, and (if justified by workload) derived
analytics. A backend scheduler performs due publication transitions. A
durable outbox dispatcher sends the successful publication event to the
existing Power Automate workflow; Power Automate sends mail through Office 365
Outlook.

There is no notification centre, notification bell, browser notification,
in-app publication notification, notification preference, or admin
notification event. Ordinary form and action success/error feedback is
separate and remains allowed.

```mermaid
flowchart LR
  Employee[Employee browser] -->|Entra sign-in; bearer token| Entra[Microsoft Entra ID]
  Admin[Admin browser] -->|Entra sign-in; bearer token| Entra
  Employee --> API[Express API]
  Admin --> API
  TV[TV display] -->|Public sanitized GET| API

  API --> C[(Cosmos: content and publication outbox)]
  API --> CM[(Cosmos: comments)]
  API --> ES[(Cosmos: employee state)]
  API --> EMP[(Cosmos: employees)]
  API --> AUD[(Cosmos: audit)]
  C --> Scheduler[Due-publication worker]
  Scheduler --> C
  C --> Dispatcher[Outbox dispatcher]
  Dispatcher --> PA[Power Automate]
  PA --> Outlook[Office 365 Outlook]
  C --> Projections[Change-feed projections]
  CM --> Projections
  ES --> Projections
  Projections --> A[(Cosmos: derived analytics)]
```

## 3. Container and partition-key design

The design retains the proposed partition keys. Cosmos transactional batches
are limited to one container and one logical partition. The `content` key is
therefore chosen to make a content publication transition and its outbox item
atomic. Other keys prioritize the dominant scoped reads described below.
Validate partition size, request-unit use, and volume assumptions before
deployment.

| Container | Partition key | Document types | Main operations and queries | Trade-offs and consistency |
|---|---|---|---|---|
| `content` | `/contentId` | `content`, `publicationOutbox`, and same-partition internal audit-outbox records | Read one entry; admin list by status/category/date; find due schedules; read and claim publication work by cross-partition indexed query | Co-locates a content item and its publication event for atomic batches. Due-work and global admin queries are cross-partition. A heavily active entry concentrates writes in its partition. Use `_etag` conditional updates for edits, schedule claims, and transitions. |
| `comments` | `/contentId` | `comment`, comment-creation activity/audit outbox records | List/sort/moderate comments for one post; read or update a comment by content ID and comment ID | Efficient per-post access; global moderation searches are cross-partition. A popular post concentrates comments in one partition. Comment + same-partition projection event may be atomic; writes to `employeeState` or `audit` are not. |
| `employeeState` | `/employeeId` | `favorite`, `postLike`, `commentLike`, `activity` | List one employee’s favorites, current relationships, and chronological activity; idempotently add/remove one relationship | Efficient private “my” queries. Aggregate likes across employees require cross-partition computation or a projection; do not make a shared boolean authoritative. |
| `employees` | `/employeeId` | `employeeProfile` | Resolve approved display attributes for an authenticated employee; admin-managed profile updates if permitted | Stable employee key is derived from validated Entra tenant/object claims, not email. Profile data is separate from authentication tokens and directory secrets. |
| `audit` | `/resourceId` | `auditRecord` | Read history for a content/comment resource; compliance export may be cross-partition | Resource-centric lookup is efficient. Actor/time investigations are cross-partition. Application-level append-only behavior does not itself guarantee tamper-proof retention. |
| `analytics` (optional, derived) | `/periodKey` | Rebuildable daily/period aggregates | Admin dashboard time series, totals, rankings, department rollups | Avoids repeated multi-container aggregation. It is not authoritative. Query and write distribution must be measured; projection can be rebuilt from source events. Define metric semantics before materializing. |

### ID, uniqueness, and indexing

- Each item has Cosmos-required `id` and the configured partition-key value.
  `contentId` is a server-generated UUID. Suggested IDs include
  `content:{contentId}`, `comment:{commentId}`,
  `favorite:{contentId}`, `postLike:{contentId}`,
  `commentLike:{commentId}`, and `activity:{activityId}`.
- Cosmos item-ID uniqueness is within a logical partition, not across the
  entire account. Deterministic relationship IDs plus conditional create /
  upsert prevent duplicate active relationships for one employee and target.
- Use an idempotency key for retried content and comment creates. Persist the
  key/result in a scope that makes its uniqueness explicit; do not rely on a
  process-local cache.
- Do not impose uniqueness on content text, category, or date. The frontend
  permits multiple entries on a date; uniqueness of words/phrases is not
  specified.
- Keep automatic indexing for fields used by known queries, subject to RU
  measurement. Ensure indexing covers `status`, `scheduledAt`,
  `scheduleVersion`, `category`, `date`, `publishedAt`, `contentId`,
  `createdAt`, and moderation state as appropriate. Consider composite indexes
  for actual sort/filter combinations such as status plus scheduled time and
  content ID plus comment date/likes. Confirm the final policy from measured
  query plans rather than indexing every field indiscriminately.
- Cross-container joins, foreign keys, cascading deletes, and cross-container
  transactions are not available. Enforce relationship validity in services
  and use idempotent change-feed projections for derived records.

## 4. Document schemas and examples

Cosmos documents are storage models, not API DTOs. They contain internal
partition keys, actor identifiers, revisions, and operational state that must
not automatically be returned to clients.

### 4.1 Content document

In `content`, partition key value is `contentId`.

```json
{
  "id": "content:6cfb2bf3-...",
  "docType": "content",
  "contentId": "6cfb2bf3-...",
  "content": "Plausible",
  "category": "WOD",
  "pronunciation": "/ˈplɔː.zə.bəl/",
  "partOfSpeech": "Adjective",
  "definition": "Seeming reasonable or likely to be true.",
  "example": "That’s a plausible explanation for the delay.",
  "date": "2026-12-09",
  "status": "Published",
  "scheduledAt": null,
  "publishedAt": "2026-12-09T03:30:00.000Z",
  "publicationVersion": 1,
  "scheduleVersion": 0,
  "createdAt": "2026-12-09T03:30:00.000Z",
  "createdBy": "tenant-id:object-id",
  "updatedAt": "2026-12-09T03:30:00.000Z",
  "updatedBy": "tenant-id:object-id",
  "deletedAt": null
}
```

`date` is the Yangon calendar date. `scheduledAt` and `publishedAt` are UTC
instants. `createdBy` / `updatedBy`, revision numbers, and deletion metadata
are storage/audit fields, not employee-facing content. Cosmos `_etag` is used
for optimistic concurrency.

### 4.2 Publication outbox document

This item is in the `content` container with the **same `contentId` partition
value** as the content document. The content transition and outbox creation
can then be a transactional batch.

```json
{
  "id": "publication:6cfb2bf3-...:1",
  "docType": "publicationOutbox",
  "contentId": "6cfb2bf3-...",
  "eventId": "publication:6cfb2bf3-...:1",
  "eventType": "content.published",
  "publicationVersion": 1,
  "occurredAt": "2026-12-09T03:30:00.000Z",
  "deliveryState": "pending",
  "attemptCount": 0,
  "nextAttemptAt": "2026-12-09T03:30:00.000Z",
  "leaseOwner": null,
  "leaseUntil": null,
  "acceptedAt": null,
  "flowRunId": null,
  "lastErrorCode": null
}
```

This operational record is not an admin notification record and is not
exposed as an in-app event feed.

### 4.3 Comment document

In `comments`, partition key value is `contentId`.

```json
{
  "id": "comment:4a2d...",
  "docType": "comment",
  "contentId": "6cfb2bf3-...",
  "authorEmployeeId": "tenant-id:object-id",
  "displayName": "May Thiri",
  "department": "Commercial",
  "text": "The proposal sounds plausible after reviewing the numbers.",
  "createdAt": "2026-12-09T04:00:00.000Z",
  "moderation": {
    "status": "visible",
    "moderatedAt": null,
    "moderatedBy": null,
    "reason": null
  },
  "deletedAt": null
}
```

`authorEmployeeId` is private and must not be sent to the public display API.
Display name and department are snapshots only if that behavior is approved;
otherwise resolve the current approved profile at read time. This is an
unresolved policy choice.

### 4.4 Employee-state documents

All examples below are in `employeeState`, partitioned by `employeeId`.

```json
{
  "id": "favorite:6cfb2bf3-...",
  "docType": "favorite",
  "employeeId": "tenant-id:object-id",
  "contentId": "6cfb2bf3-...",
  "createdAt": "2026-12-09T04:10:00.000Z"
}
```

```json
{
  "id": "postLike:6cfb2bf3-...",
  "docType": "postLike",
  "employeeId": "tenant-id:object-id",
  "contentId": "6cfb2bf3-...",
  "createdAt": "2026-12-09T04:12:00.000Z"
}
```

```json
{
  "id": "commentLike:4a2d...",
  "docType": "commentLike",
  "employeeId": "tenant-id:object-id",
  "contentId": "6cfb2bf3-...",
  "commentId": "4a2d...",
  "createdAt": "2026-12-09T04:13:00.000Z"
}
```

An activity item is a historical event, not an active relationship:

```json
{
  "id": "activity:01J...",
  "docType": "activity",
  "employeeId": "tenant-id:object-id",
  "type": "Likes Given",
  "contentId": "6cfb2bf3-...",
  "commentId": null,
  "occurredAt": "2026-12-09T04:12:00.000Z"
}
```

The activity API derives its display `text` from the linked comment/content
where possible. Avoid copying employee comment text into a second long-lived
record unless retention and deletion behavior explicitly require that.

### 4.5 Employee profile document

In `employees`, partition key value is `employeeId`.

```json
{
  "id": "employee",
  "docType": "employeeProfile",
  "employeeId": "tenant-id:object-id",
  "displayName": "Su Myat Noe",
  "department": "People Team",
  "roles": ["employee"],
  "active": true,
  "updatedAt": "2026-12-09T02:00:00.000Z"
}
```

Store only attributes approved for THRIVE use. Roles must be assigned from a
trusted Entra app-role/group mapping, not accepted from this profile document
alone or from a client request.

### 4.6 Audit document

In `audit`, partition key value is `resourceId`.

```json
{
  "id": "audit:01J...",
  "docType": "auditRecord",
  "resourceId": "comment:4a2d...",
  "actorEmployeeId": "tenant-id:admin-object-id",
  "action": "comment.hidden",
  "occurredAt": "2026-12-09T04:20:00.000Z",
  "requestId": "request-correlation-id",
  "reason": "Reason if supplied"
}
```

Record admin content changes, publication transitions, deletions, and comment
moderation. Decide separately whether employee interactions require audit
records beyond their activity history. Because `audit` is a different
container, it cannot be committed atomically with a content/comment write.
Where atomic audit intent is required, create a same-partition audit-outbox
item with the source mutation and project it idempotently into `audit`.

## 5. Employee relationships and My Activities

### Persistent state versus activity history

| Action | Persistent relationship | Historical activity |
|---|---|---|
| Like a post | One `postLike` per employee/content | Append `Likes Given` on the false-to-true transition. |
| Like a comment | One `commentLike` per employee/comment | Append `Likes Given` on the false-to-true transition. |
| Favorite content | One `favorite` per employee/content | Append `Favorites Added` when added. |
| Remove a like/favorite | Delete only that employee’s relationship | Current provider does not remove prior history or record an unlike/unfavorite type. |
| Create a comment | A comment document in `comments` | Append `Comments` for its author after successful creation. |
| Admin hide/restore/delete | Update/tombstone comment moderation state | Admin audit record, not employee activity. |

This matches the current `ActivityType` union and provider behavior:
`Comments`, `Likes Given`, `Favorites Added`. The provider records comment
creation, like additions (post and comment), and favorite additions. It does
not record removals. Seeded sample activities are prototype data and should
not be migrated as employee history.

Employee-state APIs must derive the employee partition from the validated
token and never accept an `employeeId` query/body value to choose another
person’s data. Activity and favorites queries are strictly self-scoped.

Like/favorite relationship and activity writes for the same employee can be
batched in `employeeState`. Comment creation is in another container. If the
comment activity must be reliable, write a same-partition activity-outbox item
with the comment and project it idempotently to `employeeState`. The
projection may be eventually consistent. Define what activity should display
when its content/comment is later removed.

## 6. Publishing lifecycle and email outbox

### State transitions

| Current state | Allowed operation | Next state | Email event? |
|---|---|---|---|
| New | Save as draft | `Draft` | No |
| New | Schedule for a valid future Yangon instant | `Scheduled` | No |
| New | Explicit publish now | `Published` | Yes, one event |
| `Draft` | Edit/save draft | `Draft` | No |
| `Draft` | Explicit publish now | `Published` | Yes, one event |
| `Scheduled` | Edit content or schedule while still scheduled | `Scheduled` | No |
| `Scheduled` | Cancel, if cancellation is approved | Decision required | No |
| `Scheduled` | Worker successfully claims due, unchanged schedule and transitions it | `Published` | Yes, one event |
| `Published` | Edit published fields | `Published` | No |
| `Archived` | Transition/republication | Decision required | No event unless an approved future transition explicitly republishes |

The frontend status union includes `Archived`, but it has no visible archive
action. Do not invent archive transitions or enable arbitrary client-supplied
status changes. Treat archive behavior as unresolved. Existing edits preserve
the original status; scheduled edits update Myanmar date/time while remaining
scheduled. Drafts are excluded from the scheduler even if a draft carries a
proposed `scheduledAt`.

Validation follows `src/services/publishing.ts`:

- Content date is a valid Yangon calendar date.
- Scheduled instants are UTC ISO timestamps representing a valid future
  `Asia/Yangon` date/time.
- A schedule update increments `scheduleVersion`.
- A worker rechecks `status`, `scheduledAt`, and `scheduleVersion` before
  publishing, so a reschedule/cancel cannot create a stale publication.
- Only an actual transition into `Published` creates a publication event.
  Draft saves, future schedules, and ordinary published edits do not.
- The server, not the browser, sets `publishedAt`, publication version, actor,
  and status.

### Event identity, state, leasing, and retry

- `eventId`: `publication:{contentId}:{publicationVersion}`. The
  `publicationVersion` increments on each approved transition into Published.
  Whether content may ever be republished after archive is unresolved.
- `scheduleVersion`: increment whenever a schedule is created, changed, or
  cancelled. The worker must compare it with the current content document.
- Outbox states: `pending`, `leased`, `retryScheduled`, `accepted`,
  `deadLetter`.
- A worker conditionally changes `pending`/due `retryScheduled` to `leased`
  using `_etag`, setting `leaseOwner` and `leaseUntil`. Expired leases may be
  reclaimed. Claiming is idempotent and attempts are recorded.
- Transient failures use exponential backoff with jitter and a configurable
  cap; permanent/repeated failures go to `deadLetter` for operator
  reconciliation. Exact retry limits and alerting thresholds require
  operational confirmation.
- The dispatcher sends the stable event ID to the secured existing Power
  Automate workflow. It does not call Microsoft Graph and does not send email
  itself.
- A successful HTTP/flow acceptance means the workflow accepted the request;
  it does not prove that Outlook delivered the email. The flow should dedupe
  event IDs. A timeout after acceptance is ambiguous, so reconcile or retry
  through an idempotent receiver rather than promising exactly-once mail.
- Never expose the outbox as an admin notification stream. Delivery diagnostics
  belong in restricted operational logs/monitoring.

## 7. API contract (version 1)

All API routes use `/api/v1`. Responses are DTOs, not raw Cosmos documents.
The current backend error middleware uses a nested `error` object; standardize
it as:

```json
{
  "error": {
    "code": "COMMENT_TARGET_MISSING",
    "message": "Your sentence doesn't include the word or phrase. Please try again.",
    "details": null,
    "requestId": "..."
  }
}
```

Common codes: `INVALID_REQUEST` (400), `UNAUTHENTICATED` (401),
`FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` (409),
`VALIDATION_FAILED` (422), `RATE_LIMITED` (429),
`INTERNAL_ERROR` (500), and `DEPENDENCY_UNAVAILABLE` (503).
Endpoint-specific codes are noted below. Do not return private existence
details for records a caller is not allowed to see.

DTO conventions:

- JSON uses camelCase. IDs, actor fields, aggregate counts, publication
  timestamps, status, and viewer state are server-generated.
- `date` is `YYYY-MM-DD` in `Asia/Yangon`; `scheduledAt`, `publishedAt`,
  `createdAt`, and `updatedAt` are ISO UTC instants.
- `ContentDto` contains current frontend content fields plus explicit nullable
  `scheduledAt`/`publishedAt`. `likes` is an aggregate count; `liked` and
  `favorite` are the authenticated viewer’s state, not persisted content
  fields.
- Pagination uses an opaque `cursor` and bounded `limit`; do not use
  client-controlled Cosmos continuation tokens as authorization.
- For creates, clients may send `Idempotency-Key`. Replaying the same key and
  same request returns the original result; reusing it for different input
  returns `409 IDEMPOTENCY_KEY_REUSED`.
- Use `If-Match`/ETag on admin edits, moderation, and state transitions;
  mismatches return `409 VERSION_CONFLICT`.

### DTO shapes

```ts
type Category = 'WOD' | 'POD';
type ContentStatus = 'Draft' | 'Scheduled' | 'Published' | 'Archived';

interface ContentDto {
  id: string;
  content: string;
  category: Category;
  pronunciation: string;
  partOfSpeech: string;
  definition: string;
  example: string;
  date: string;
  status: ContentStatus;
  scheduledAt: string | null;
  publishedAt: string | null;
  likes: number;
  liked: boolean;
  favorite: boolean;
}

interface CommentDto {
  id: string;
  postId: string;
  name: string;
  department: string;
  initials: string;
  text: string;
  date: string;
  likes: number;
  liked: boolean;
  hidden: boolean;
}

interface ActivityDto {
  id: string;
  postId: string;
  type: 'Comments' | 'Likes Given' | 'Favorites Added';
  date: string;
  text: string;
}

interface Page<T> {
  items: T[];
  nextCursor: string | null;
}
```

The DTOs deliberately resemble frontend types where useful, but they omit
private employee identifiers. Persisted documents remain separate. API
responses may be mapped to these frontend shapes until a later frontend type
change is explicitly approved.

### Endpoint specification

| Method and route | Authorization | Request → response | Validation, errors, idempotency/concurrency |
|---|---|---|---|
| `GET /api/v1/me` | Authenticated employee/admin | No body → `{ employeeId, displayName, department, roles }` | Profile comes from validated Entra identity and approved mapping. `401 UNAUTHENTICATED`, `403 EMPLOYEE_NOT_ALLOWED`. |
| `GET /api/v1/content` | Employee/admin | Query `category?`, `search?`, `favorite?`, `cursor?`, `limit?` → `Page<ContentDto>` | Published-only. Favorite filter is caller-scoped. Validate category, cursor, and bounded limit. `400 INVALID_REQUEST`, `401`, `429`, `503`. |
| `GET /api/v1/content/:id` | Employee/admin | No body → `ContentDto` | Published-only; never reveal draft/scheduled content. `401`, `404 NOT_FOUND`. |
| `GET /api/v1/content/:id/comments` | Employee/admin | Query `sort=relevant\|newest`, `cursor?`, `limit?` → `Page<CommentDto>` | Visible comments only, on published content. Stable ordering/tie-breaker. `400`, `401`, `404`, `429`. |
| `POST /api/v1/content/:id/comments` | Employee | `{ "text": string }` → `201 { "comment": CommentDto }` | Nonblank, proposed max 500 chars (limit requires confirmation), target inclusion checked server-side using the current case-insensitive substring rule. `401`, `404`, `409 IDEMPOTENCY_KEY_REUSED`, `422 COMMENT_TARGET_MISSING` / `COMMENT_INVALID`. |
| `PUT /api/v1/content/:id/like` | Employee | No body → `{ liked: true, likes: number }` | Idempotently create caller relationship; return resulting count. `401`, `404`, `429`. |
| `DELETE /api/v1/content/:id/like` | Employee | No body → `{ liked: false, likes: number }` | Idempotently remove only caller relationship. `401`, `404`, `429`. |
| `PUT /api/v1/comments/:id/like` | Employee | No body → `{ liked: true, likes: number }` | Comment must be visible and belong to published content. `401`, `404`, `429`. |
| `DELETE /api/v1/comments/:id/like` | Employee | No body → `{ liked: false, likes: number }` | Idempotently remove only caller relationship. `401`, `404`, `429`. |
| `PUT /api/v1/content/:id/favorite` | Employee | No body → `{ favorite: true }` | Idempotently create caller’s favorite. `401`, `404`, `429`. |
| `DELETE /api/v1/content/:id/favorite` | Employee | No body → `{ favorite: false }` | Idempotently remove caller’s favorite. `401`, `404`, `429`. |
| `GET /api/v1/me/activities` | Employee | Query `type?`, `cursor?`, `limit?` → `Page<ActivityDto>` | Server scopes to token employee; newest first; only current type values. `400`, `401`, `429`. |
| `GET /api/v1/admin/content` | Admin | Query `status?`, `category?`, `search?`, `from?`, `to?`, `cursor?`, `limit?` → `Page<ContentDto>` | Includes admin-visible statuses; validates date range and pagination. `400`, `401`, `403`, `429`. |
| `POST /api/v1/admin/content` | Admin | Content fields plus `action: "draft"\|"publishNow"\|"schedule"` and optional `scheduledAt` → `201 { content: ContentDto }` | Require content/category/definition/example/date; WOD requires part of speech; pronunciation may be empty; POD pronunciation/part of speech normalized empty. Schedule requires valid future Yangon instant. `Idempotency-Key`; only `publishNow` creates outbox. `400`, `401`, `403`, `409`, `422`. |
| `PATCH /api/v1/admin/content/:id` | Admin | Editable fields and optional `scheduledAt`; `If-Match` → `{ content: ContentDto }` | Never accept `likes`, `liked`, `favorite`, `publishedAt`, actor IDs, or arbitrary status. Preserve existing status. Published edit emits no event. Scheduled edit increments schedule version. `400`, `401`, `403`, `404`, `409 VERSION_CONFLICT`, `422`. |
| `POST /api/v1/admin/content/:id/publish` | Admin | `If-Match` header; no body → `{ content: ContentDto }` | Explicit immediate publish. Atomically update status/time/version and create deterministic outbox item. `401`, `403`, `404`, `409`, `422 INVALID_TRANSITION`. |
| `POST /api/v1/admin/content/:id/cancel-schedule` | Admin | `If-Match`; no body → `{ content: ContentDto }` | Proposed endpoint only; cancellation semantics/status destination require confirmation. Must invalidate old schedule version. `401`, `403`, `404`, `409`. |
| `DELETE /api/v1/admin/content/:id` | Admin | `If-Match`; no body → `204` | Recommended audited soft delete; relationship cleanup/retention policy required. `401`, `403`, `404`, `409`. |
| `PATCH /api/v1/admin/comments/:id` | Admin | `{ "hidden": boolean, "reason"?: string }`; `If-Match` → `{ comment: CommentDto }` | Only moderation state/reason may change; text is immutable. Write audit intent. `400`, `401`, `403`, `404`, `409`. |
| `DELETE /api/v1/admin/comments/:id` | Admin | Optional `{ "reason"?: string }`; `If-Match` → `204` | Tombstone/retention decision required; write audit. `401`, `403`, `404`, `409`. |
| `GET /api/v1/admin/analytics` | Admin | Query `from`, `to`, `interval=day\|week\|month` → `{ totals, series, topContent, topComments, departments }` | Yangon date bounds; bounded range; metric definitions must be approved. `400`, `401`, `403`, `429`, `503`. |
| `GET /api/v1/admin/analytics/export` | Admin | Query `report`, `from`, `to`, `format=csv` → `text/csv` attachment | Allowlisted reports, bounded range/rows, CSV formula-injection protection. `400`, `401`, `403`, `422`, `429`, `503`. |
| `GET /api/v1/display` | Public, no token | No body → `{ posts: ContentDto[], comments: CommentDto[], stats, updatedAt }` | Only published and visible records; allowlisted display fields; neutral `liked`/`favorite`; integer nonnegative stats; cache policy and rate limit. `429`, `503`. |

Authentication is handled by Entra sign-in in the client, not a bespoke
username/password endpoint. The API’s current-user endpoint is `GET /me`.

## 8. Frontend/API/database mapping

| Existing frontend field | Proposed API field | Stored database field | Transformation / scope |
|---|---|---|---|
| `LearningContent.id` | `id` | `content.id` | Server-generated ID; not supplied on create. |
| `content`, `category`, `pronunciation`, `partOfSpeech`, `definition`, `example` | Same names | Same names on content document | Persist content. WOD/POD normalization follows existing form behavior. |
| `LearningContent.date` | `date` | `content.date` | Yangon calendar day; do not treat as UTC instant. |
| `status` | `status` | `content.status` | Server-owned transitions; current union includes `Archived`, but archive policy is unresolved. |
| `scheduledAt`, `publishedAt` (optional frontend) | Nullable ISO UTC timestamps | Content document timestamps | Normalize missing frontend properties to API `null`; server owns values. |
| `LearningContent.likes` | `likes` | Derived from relationship records/projection | Aggregate, not a content-owned user action. |
| `LearningContent.liked` | `liked` | Presence of caller’s `postLike` | Employee-specific. Always neutral false in public TV response. |
| `LearningContent.favorite` | `favorite` | Presence of caller’s `favorite` | Employee-specific. Always neutral false in public TV response. |
| `CommunityComment.id` | `id` | `comment.id` | Server-generated. |
| `CommunityComment.postId` | `postId` | `comment.contentId` | Map frontend `postId` to storage `contentId`. |
| `name`, `department`, `initials` | Same display fields | `displayName`, `department` snapshot or profile projection | Public data only if approved; derive initials. `authorEmployeeId` remains private. Snapshot/current-profile choice unresolved. |
| `CommunityComment.text` | `text` | `comment.text` | Immutable employee text; validate on server. |
| `CommunityComment.date` | `date` | `comment.createdAt` | Map ISO UTC timestamp to frontend date field. |
| `CommunityComment.likes`, `liked` | `likes`, `liked` | Count projection and caller `commentLike` relationship | `likes` aggregate; `liked` is caller-specific. TV gets neutral false. |
| `CommunityComment.hidden` | `hidden` | `moderation.status` | Map `hidden = status !== "visible"`; admin DTO may include moderation metadata separately. |
| `Activity.postId` | `postId` | `activity.contentId` | Map field name. Employee ID is implicit in employee partition and not returned. |
| `Activity.type` | Same union | `activity.type` | Current values: `Comments`, `Likes Given`, `Favorites Added`. |
| `Activity.date` | `date` | `activity.occurredAt` | Map timestamp; append historical event separately from relationship document. |
| `Activity.text` | `text` | Not necessarily stored | Derive from linked comment/content; do not duplicate sensitive text without retention approval. |
| Admin form status/date/publication fields | Request `action`, `scheduledAt`; response `ContentDto` | Content fields plus revisions/actor/timestamps | Do not accept client aggregate values or arbitrary status. Admin service maps form mode to explicit server action. |
| `DisplayPayload.posts/comments/stats/updatedAt/source` | `posts`, `comments`, `stats`, `updatedAt` | Content/comment plus derived aggregate records | Frontend parser adds `source: "live"`; API need not return `source`. Public payload must be sanitized. |

The UI form currently sends a status-shaped `ContentInput`; the proposed API
uses an explicit action to make publishing side effects unambiguous. That
requires a service-adapter mapping, not a UI redesign.

## 9. Security and operations

- **Entra validation:** Validate token signature, issuer, tenant, audience,
  expiry, and API scopes/app roles. Derive `employeeId` from trusted tenant
  and object claims. Never trust actor IDs/roles from request JSON.
- **Authorization:** Require employee authorization on employee endpoints and
  admin role/group authorization on every admin endpoint. UI route visibility
  is not a security control.
- **TV:** Keep `/api/v1/display` read-only and public. Return only published
  content, visible comments, approved display names/departments, neutral viewer
  flags, and aggregate statistics. No employee IDs, emails, tokens, drafts,
  schedule data, or hidden comments.
- **Sensitive data:** Minimize stored profile attributes. Separate identity
  keys from display attributes. Apply least-privilege Cosmos access and never
  log tokens or comment text by default.
- **Audit and retention:** Audit administrative content changes, publish
  transitions, moderation, and deletions. Define retention, privacy review,
  and whether stronger immutable archival is required. Soft delete is
  recommended until retention rules are confirmed.
- **Rate limits:** Apply per-employee and per-IP/API limits to comment,
  reaction, export, and public display endpoints; exact thresholds are
  operational configuration, not a product rule.
- **Validation:** Validate route params, query and body schemas; enforce
  business validation on the server. Keep server-side sentence inclusion
  validation even if the UI also validates.
- **Pagination:** Require bounded page sizes, stable sort keys, opaque
  continuation cursors, and authorization on every page request.
- **Secrets:** Store Power Automate endpoint credentials/configuration in
  backend secret storage (such as an approved Azure secret store). Never use
  `VITE_*` variables or put the endpoint/secret in browser code.
- **Logging/monitoring:** Add correlation/request IDs, structured logs,
  Cosmos throttling/latency metrics, scheduler/outbox age and retry metrics,
  dead-letter alerts, and Power Automate response tracking. Redact PII and
  credentials. The current backend already has Helmet, CORS, request logging,
  validation middleware, and a centralized error handler; retain and harden
  these.
- **Consistency:** Use ETags for edits and conditional schedule claims. Use
  deterministic outbox/event IDs and idempotent operations. Account for
  eventual consistency in projections and explain it where counts are
  returned.

## 10. Unresolved decisions requiring confirmation

1. Provide the application specification and ERD, or confirm that this draft
   is the new baseline.
2. Confirm Entra tenant, employee identity source, approved profile attributes,
   admin app role/group, and account offboarding behavior.
3. Confirm whether name/department on comments are snapshots or resolved from
   the latest employee profile.
4. Confirm comment and content maximum lengths, Unicode/whitespace behavior
   for sentence validation, and whether employees may edit/delete comments.
5. Confirm whether a saved draft may retain a proposed schedule and how it is
   converted to an active `Scheduled` item.
6. Confirm schedule cancellation, archive transitions, and whether archived
   content can ever be republished.
7. Confirm soft-delete behavior, cleanup rules, audit retention, and any
   compliance requirements.
8. Confirm what My Activities should show after unlike/unfavorite and whether
   comment activity remains visible after a comment/content is removed.
9. Confirm analytics definitions: unique participant, department membership,
   reaction totals, time zone boundaries, and report retention.
10. Confirm the existing Power Automate trigger authentication, request/response
    contract, recipient source, sender, event deduplication mechanism, retry
    policy, and reconciliation owner.
11. Confirm expected traffic, Cosmos region/consistency, throughput/cost
    constraints, and operational alerting thresholds.
12. Confirm whether `/api/v1` is acceptable as the API version prefix; the
    current publishing document uses unversioned `/api` routes.

## 11. Recommended implementation sequence

1. Resolve the ERD/specification gap and the business decisions above.
2. Approve API DTOs, error format, validation rules, pagination, and frontend
   mapping.
3. Confirm Entra tenant/app roles and operational ownership; implement
   authentication/authorization before exposing business data.
4. Configure backend Cosmos access and repositories; implement content and
   comments with ETag concurrency, idempotency, and audit intent.
5. Implement explicit content transitions, scheduler claims, same-partition
   publication outbox, Power Automate delivery, retries, and reconciliation.
6. Implement employee relationships and activity projection; verify strict
   employee scoping.
7. Implement moderation, public display sanitization, analytics projection,
   and safe CSV export.
8. Replace frontend mock adapters incrementally while preserving existing UI;
   add contract, authorization, concurrency, schedule, idempotency, and display
   regression tests.

No phase-2 source implementation is included in this design draft.
