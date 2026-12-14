# THRIVE Phase 2 — Technical Gap Resolution

> **Focused decision proposal — for review, not implementation.**
> This is a separate addendum to `phase-2-cosmos-api-final-design.md`. It does
> not modify that design, application source, or existing API implementation.
> The core domain containers and public API DTOs remain unchanged unless noted.

## 1. Scope and source behavior

This addendum resolves technical details for idempotency, reaction-count
projections, audit delivery, Power Automate outcomes, and employee display
profile handling. It retains the five proposed core containers:
`content`, `comments`, `employeeState`, `employees`, and `audit`.
`analytics` remains optional derived data. No notification centre, notification
bell, browser notification, in-app publication notification, preference, or
admin notification event is introduced.

The current frontend behavior used as the source of truth for action semantics:

- `src/types/thrive.ts` defines `LearningContent.likes`, `liked`, and
  `favorite`; `CommunityComment.likes`, `liked`, and `hidden`; and
  `ActivityType` as `Comments | Likes Given | Favorites Added`.
- `src/components/thrive/provider.tsx` toggles likes/favorites in memory. It
  records an activity when a user adds a favorite, likes a post/comment, or
  creates a comment. Unlike/unfavorite does not remove historical activity or
  create a new activity type. Comment activity is recorded after the mock
  adapter accepts the comment.
- `src/services/thrive-api.ts` has mock-only methods; its comment rule is
  case-insensitive substring inclusion.
- `src/services/publishing.ts` centralizes Yangon time conversion, keeps edits
  from republishing existing entries, and defines an event only on a
  transition into `Published`.
- `docs/phase-2-cosmos-api-final-design.md` defines the five core containers,
  `/contentId` for content/comments, `/employeeId` for employee state, and
  `/resourceId` for audit. Its API response fields remain in place.

No separate application specification or ERD is present in the repository.
Unspecified retention, flow capabilities, traffic, and employee-data
approvals remain decisions, not assumed requirements.

## 2. Idempotency

### 2.1 Key scope and request fingerprint

Require `Idempotency-Key` for retriable create/transition `POST` operations:
admin content creation, comment creation, and explicit immediate publication.
The key is scoped to:

```text
tenant + authenticated actor + HTTP method + normalized route/resource + key
```

The server validates key syntax/length and computes a canonical request
fingerprint, for example SHA-256 over canonical JSON after applying API
defaults. Include all semantically relevant request fields (including action
and schedule instant); exclude authorization headers, tracing headers, and
the idempotency key itself. The raw key is not logged. Reusing the same scoped
key with a different fingerprint returns `409 IDEMPOTENCY_KEY_REUSED`.

The caller supplies a high-entropy key (for example a random UUID), not a
content ID. Keys from different actors or routes do not collide. The exact
minimum entropy and accepted format should be fixed in API validation.

### 2.2 Idempotency record

Store operation records in the same core container and logical partition as
the resource transaction whenever possible. Do not add a core
`idempotency` container.

```json
{
  "id": "idempotency:create:<scope-digest>",
  "docType": "idempotency",
  "operation": "admin.content.create",
  "scopeDigest": "<sha256-of-tenant-actor-method-route-key>",
  "requestFingerprint": "<sha256-of-canonical-request>",
  "resourceId": "c_<deterministic-content-id>",
  "state": "completed",
  "responseStatus": 201,
  "responseBody": {
    "content": {
      "id": "c_<deterministic-content-id>",
      "content": "Plausible",
      "category": "WOD",
      "status": "Draft"
    }
  },
  "createdAt": "2026-12-09T04:30:00.000Z",
  "responseExpiresAt": null
}
```

The sample response is abbreviated. Persist the original API status and
response DTO for a successful operation; never persist access tokens or
secrets. Storage-only fields such as scope digest and fingerprint are not API
fields.

### 2.3 Content create when the client does not know the new ID

For `POST /api/v1/admin/content`, derive the new `contentId` on the server
from the scoped key, independently of the request body:

```text
scopeDigest = SHA-256(tenant | actor | method | route | key)
contentId   = "c_" + base64url(scopeDigest)
```

The request fingerprint is computed separately. This means:

- A retry with the same actor, route, key, and body derives the same
  `contentId`.
- A different body with that same key derives the same partition but a
  different fingerprint, so the server returns `409` rather than creating a
  second entry.
- A new key is a new create intent and can create another entry. This matches
  the current lack of a unique word/date rule.
- The client does not need to predict or persist a content ID before its
  first request.

Create these documents in one Cosmos transactional batch in `content`, all
with partition-key value `contentId`:

1. The content document.
2. The idempotency record containing the original response.
3. An `auditIntent` record for the admin create.
4. An outbox event only if the request explicitly creates the entry as
   `Published` using `publishNow`.

The batch is all-or-nothing. The deterministic content ID also blocks duplicate
creation if a response record is later compacted, provided the content or a
tombstone remains.

### 2.4 Comment creation

The request already identifies the comment container partition (`contentId`).
Derive `commentId` from the scoped key and create the following in one
transactional batch in `comments`, partitioned by `contentId`:

1. The comment record.
2. The idempotency record, including the original `201` response.
3. A `commentActivityIntent` for the author’s `Comments` activity.
4. An `auditIntent` only if comment creation is in the approved audit scope.

A retry reads the idempotency record. A matching fingerprint returns the
original response; a mismatch returns `409`. Keep a deleted comment’s
tombstone/idempotency claim for the required retention period so that a late
retry cannot create a duplicate comment.

### 2.5 Explicit publication

For `POST /api/v1/admin/content/:id/publish`, the known content ID supplies
the `content` partition. In one transactional batch:

1. Conditionally replace the content document using its ETag, moving it into
   `Published`, setting `publishedAt`, and incrementing `publicationVersion`.
2. Create the publication outbox item whose ID is
   `publication:{contentId}:{publicationVersion}`.
3. Create the idempotency result and audit intent.

The same key/fingerprint returns the original response after a lost response.
A different key for an already-published item must not create another event;
return a state conflict (`409 INVALID_TRANSITION` or `409 ALREADY_PUBLISHED`).
The deterministic outbox ID is a second duplicate-prevention barrier.

### 2.6 Other retryable operations

- **PUT/DELETE like and favorite:** deterministic relationship ID per
  employee/target makes the operation naturally idempotent. Only a genuine
  active-state transition emits a reaction-change event or activity.
  Repeating `PUT` while active and `DELETE` while inactive has no additional
  count or activity effect.
- **PATCH admin edits/moderation:** require `If-Match`. A retry after a
  successful write with the stale ETag returns `409 VERSION_CONFLICT`; it
  cannot repeat a side effect. If a client needs the original response after
  a lost response, it may additionally use an idempotency key.
- **DELETE:** soft-delete is idempotent; repeated delete of the same
  tombstone returns the documented success/no-op and creates no second audit
  intent.
- **Schedule worker:** deterministic publication event ID plus status,
  schedule version, and ETag checks prevent duplicate transitions.
- **Read and CSV endpoints:** no write idempotency record is needed.

### 2.7 Concurrency, recovery, and retention

For concurrent requests with the same key, both may initially see no record.
Only one transactional batch can create the deterministic content/comment ID
and idempotency record. The losing request reads the committed record and
compares fingerprints; it returns the stored response if equal or `409` if
different. A transient/unknown batch result is resolved by reading that same
known partition before retrying.

Cosmos transaction boundaries prevent partial content + idempotency +
publication-outbox writes. Power Automate is invoked only after the transaction
commits, through the outbox, never inside the request transaction.

Do not configure an arbitrary short TTL. Retain the idempotency claim for at
least as long as its resource/tombstone can be retried. The response snapshot
may be compacted only under an approved retention policy; retain enough
fingerprint/resource tombstone data to prevent a duplicate and return a
defined `409 IDEMPOTENCY_RESULT_EXPIRED` if the original response can no longer
be replayed. Exact retention duration and content-erasure interaction require
confirmation.

## 3. Reaction aggregate projections

### 3.1 Authoritative relationship and event records

Individual post likes and comment likes remain in `employeeState`, partitioned
by `/employeeId`. They are the source of truth; `LearningContent.liked` and
`CommunityComment.liked` remain viewer-specific API fields, not shared stored
booleans.

Keep one relationship item per employee/target:

```json
{
  "id": "postLike:6cfb2bf3-...",
  "docType": "reaction",
  "reactionType": "postLike",
  "employeeId": "tenant-id:object-id",
  "contentId": "6cfb2bf3-...",
  "targetId": "6cfb2bf3-...",
  "active": true,
  "revision": 3,
  "updatedAt": "2026-12-09T04:40:00.000Z"
}
```

`active` belongs to this employee-target relationship; it is not a shared
content/comment aggregate or a replacement for the relationship. Keep
inactive relationship records so the change feed can observe unlikes. Do not
hard-delete reaction documents before their transitions have been projected.

When active state changes, create an immutable `reactionChange` document in
the same employee partition and same transaction as the relationship update:

```json
{
  "id": "reactionChange:<relationship-digest>:3",
  "docType": "reactionChange",
  "targetType": "post",
  "targetId": "6cfb2bf3-...",
  "contentId": "6cfb2bf3-...",
  "relationshipId": "postLike:6cfb2bf3-...",
  "revision": 3,
  "fromActive": false,
  "toActive": true,
  "occurredAt": "2026-12-09T04:40:00.000Z"
}
```

For a comment like, use `targetType: "comment"`, the comment ID as
`targetId`, and retain `contentId` for routing to the comment partition.
An event ID includes a digest of employee identity so it is unique without
putting a raw employee identifier in the ID.

An activity event is distinct from the relationship and change event. A
false-to-true post/comment like creates a `Likes Given` activity in the same
`employeeState` transaction. An unlike changes the relationship and emits a
count-change event, but does not remove the earlier activity; this matches the
provider. A later re-like emits a new activity. Favorites follow the same
rule for `Favorites Added`. Comment creation activity is handled by the
`commentActivityIntent` described above because comments and employee state
are separate partitions/containers.

### 3.2 Aggregate location

Do not add another core container and do not store a shared boolean. Store
materialized count documents in the target’s existing logical partition:

- Post count in `content`, partition `/contentId`, document ID
  `reactionAggregate:post:{contentId}`.
- Comment count in `comments`, partition `/contentId`, document ID
  `reactionAggregate:comment:{commentId}`.

Example:

```json
{
  "id": "reactionAggregate:post:6cfb2bf3-...",
  "docType": "reactionAggregate",
  "targetType": "post",
  "targetId": "6cfb2bf3-...",
  "activeCount": 42,
  "projectionGeneration": "generation-01J...",
  "updatedAt": "2026-12-09T04:40:02.000Z"
}
```

The matching comment document uses `targetType: "comment"` and the comment ID.
The public API continues to return the existing `likes` numeric field, mapped
from `activeCount`. It does not expose projection internals.

Example per-relationship projection state, also in the target partition:

```json
{
  "id": "reactionProjectionState:postLike:<relationship-digest>",
  "docType": "reactionProjectionState",
  "targetType": "post",
  "targetId": "6cfb2bf3-...",
  "relationshipDigest": "<employee-and-target-digest>",
  "lastAppliedRevision": 3,
  "active": true,
  "generation": "generation-01J..."
}
```

For comments, the same state is stored in the `comments` partition identified
by the comment's `contentId`.

### 3.3 Change-feed projection and duplicate prevention

1. A Cosmos Change Feed Processor consumes insert-only `reactionChange`
   records from `employeeState`. It uses a dedicated operational lease
   container (or a deliberately shared processor lease container with unique
   lease prefixes); this is infrastructure, not a sixth THRIVE domain
   container.
2. The processor routes each event by `targetType`, `targetId`, and
   `contentId` to the appropriate target partition.
3. In the target partition, keep a `reactionProjectionState` item per
   relationship with its last applied revision and active state. In one
   transactional batch, compare revisions, calculate
   `delta = toActive - projectedActive`, update that state, and update the
   aggregate count. Older/equal revisions are ignored. This handles duplicate
   delivery and protects against out-of-order events for one relationship.
4. Use ETags and retry conflicts when multiple employees change the same
   popular target concurrently. A retry rereads projection state before
   applying the delta.
5. Advance the change-feed checkpoint only after the target batch succeeds.
   The processor is at-least-once; per-relationship revisions and target
   partition transactions make processing idempotent.
6. If a count would become negative, do not clamp it silently. Stop/retry the
   projection item, emit an operational error, and reconcile from source
   relationships.

Keep source change records and projection state long enough for recovery.
Deleting change records or dedupe state before the relevant feed checkpoint
and recovery window have passed can reintroduce duplicate deltas.

### 3.4 Consistency and rebuild

Counts are **eventually consistent**. A successful `PUT`/`DELETE` returns the
caller’s canonical relationship state immediately, but the existing `likes`
aggregate may lag until the projector catches up. The API DTO stays unchanged;
clients may optimistically update the count as the current provider does.
Favorites and the caller’s `liked` state are read from that employee’s
relationship, not from the aggregate.

Rebuild from the authoritative current reaction relationship documents in
`employeeState`, not from the possibly damaged aggregate:

1. Build a new projection generation by cross-partition scanning reaction
   documents, including inactive records and revisions, and deriving each
   target’s active count.
2. Capture and replay reaction-change feed events from before the scan. Use
   per-relationship revision state so a scanned revision is not counted again
   when its event is replayed.
3. Catch the new generation up to a known feed position, briefly pause
   projection cutover (not user relationship writes), then atomically switch
   the active generation pointer and resume processing. Continue consuming
   source events throughout the process or retain them for replay.
4. For a rebuild, create a staging generation and scan authoritative reaction
   relationship records, including inactive records and revisions. Seed
   staging per-relationship state and counts from that scan. Replay
   change-feed records from a position captured before the scan; apply an
   event only if its revision is newer than the staged relationship revision.
   This covers relationships created/changed while the scan is running.
5. Catch up the staging generation. For each target, briefly pause projection
   application (not employee relationship writes), atomically update that
   target's aggregate count and `projectionGeneration`, then resume processing
   held events against the new generation. Keep feed events until the
   checkpoint advances. Clean up the old generation only after recovery
   validation.
6. Compare sampled/full target counts against active authoritative
   relationships and record the rebuild generation and completion time.

The scan/catch-up barrier must be verified against the chosen Cosmos
consistency and processor implementation before implementation. If a safe
barrier cannot be established, pause reaction writes briefly during final
reconciliation rather than publish an unverified count. The per-target
generation marker and revisions prevent double application when a scanned
relationship already reflects a change-feed event. Expected event volume and
hot-target contention determine whether a single counter document is
sufficient; do not shard counts until measured.

## 4. Audit reliability

### 4.1 Three distinct records

1. **Authoritative source record:** the content/comment and its resulting
   moderation/publication state. This determines actual application state.
2. **Audit intent/outbox record:** written in the same transactional batch as
   an audited source mutation, in the same container and logical partition.
   It records that an audit projection is required.
3. **Projected audit record:** appended to the separate `audit` container for
   investigation/reporting. It is a projection, not the source of truth.

Do not claim an operation succeeded if the authoritative change and its audit
intent cannot be committed together. The projection may lag, but the intent
must remain durable.

### 4.2 Intent event and projection

For content writes, store `auditIntent` in `content` with partition
`contentId`. For comment moderation, store it in `comments` with partition
`contentId`. These writes are in the same transactional batch as the source
record update and use the same ETag condition.

```json
{
  "id": "auditIntent:content:6cfb2bf3-...:7",
  "docType": "auditIntent",
  "eventId": "content:6cfb2bf3-...:revision:7",
  "resourceId": "6cfb2bf3-...",
  "resourceType": "content",
  "resourceRevision": 7,
  "actorEmployeeId": "tenant-id:admin-object-id",
  "action": "content.updated",
  "occurredAt": "2026-12-09T04:45:00.000Z",
  "requestId": "request-correlation-id",
  "safeChangeSummary": ["definition"],
  "projectionState": "pending",
  "attemptCount": 0,
  "projectedAt": null,
  "lastErrorCode": null
}
```

`safeChangeSummary` must not include secrets or unnecessary employee text.
Use deterministic event IDs from resource type/ID/revision/action; the same
source revision must not create multiple audit events.

The audit projector consumes source-container change feeds and writes:

```json
{
  "id": "audit:content:6cfb2bf3-...:revision:7",
  "docType": "auditRecord",
  "resourceId": "6cfb2bf3-...",
  "eventId": "content:6cfb2bf3-...:revision:7",
  "resourceType": "content",
  "actorEmployeeId": "tenant-id:admin-object-id",
  "action": "content.updated",
  "occurredAt": "2026-12-09T04:45:00.000Z",
  "requestId": "request-correlation-id",
  "safeChangeSummary": ["definition"]
}
```

The audit record ID is deterministic in the `audit` partition
`resourceId`. Create it conditionally. If a retry encounters the same ID,
verify the event ID/fingerprint and treat it as already projected; a mismatch
is an integrity error, not a successful duplicate.

After destination persistence, mark the source intent projected (or maintain a
separate checkpoint/receipt) with an ETag condition. If the projector crashes
after writing `audit` but before marking the intent, replay sees the
deterministic audit ID and safely completes the receipt. Do not advance the
source feed checkpoint until destination write and receipt handling succeed.

### 4.3 Failure detection and recovery

- Change Feed Processor checkpoints/leases show which source partitions have
  advanced. Alert on lease loss, processor errors, oldest unprojected intent
  age, and growing source-to-audit lag.
- Keep projection state (`pending`/`projected`, attempt count, last error, and
  projected time) in the source intent or a same-partition receipt.
- A periodic reconciler compares source audit-intent event IDs against
  projected `audit` event IDs and requeues missing records idempotently.
- Failed writes retry with backoff; malformed or conflicting events go to an
  operator-visible dead-letter/error state. Do not silently drop audit intent.
- Keep intents until projection is confirmed and the approved recovery window
  has passed. Keep audit records according to the separately approved audit
  retention policy.
- Audit and reaction processors need operational lease storage. The lease
  container is infrastructure and does not change the five core domain
  containers.

## 5. Power Automate delivery lifecycle

### 5.1 Publication event and outbox states

Keep the publication outbox in `content`, partitioned by the matching
`contentId`. The publication transition and outbox item commit atomically.
The event ID remains:

```text
publication:{contentId}:{publicationVersion}
```

The event ID is unchanged across delivery retries. Only a successful
transition into `Published` creates it. A draft, a future schedule, and an
edit of an already-published entry do not.

| State | Exact meaning |
|---|---|
| `pending` | Publication event committed; no worker currently owns a lease. |
| `leased` | A worker conditionally claimed the event and has a lease expiry. No conclusion about flow acceptance or email exists yet. |
| `accepted` | Power Automate returned the configured successful acceptance response (for example 2xx/202). It means the flow accepted/started the request, not that its Outlook action succeeded. |
| `emailActionSucceeded` | A trusted flow callback/report states the Office 365 Outlook send action completed successfully. This is not recipient delivery confirmation. |
| `deliveryConfirmed` | An approved, trustworthy downstream signal confirms recipient-side delivery. Use only if such a signal exists; the ordinary Outlook connector action does not establish this state. |
| `retryScheduled` | A known retryable failure occurred, and the next retry time is recorded. |
| `reconciliationRequired` | Outcome is ambiguous (for example, backend timed out after sending and cannot know whether the flow accepted it), or automated recovery could duplicate a send. Operator/flow-run reconciliation is required. |
| `deadLetter` | A known permanent failure or exhausted configured retries requires correction/manual requeue. Preserve event ID and attempt history. |

Store `attemptCount`, `nextAttemptAt`, `leaseOwner`, `leaseUntil`,
`acceptedAt`, `flowRunId`, `flowOutcomeAt`, `lastErrorClass`, and sanitized
error code. Do not store Power Automate credentials in the event document.

### 5.2 Dispatch, failure reporting, and deduplication

- On a known pre-acceptance transient failure, move to `retryScheduled` with
  exponential backoff and jitter. Examples include an explicitly retryable
  throttling response or a confirmed temporary service response.
- Authentication/configuration failures, invalid payloads, and other
  permanent 4xx responses go to `deadLetter` and alert operations; repeated
  retries do not fix configuration.
- If the request times out after it may have reached Power Automate, the
  outcome is ambiguous. If the flow has a durable dedupe ledger keyed by
  `eventId`, retrying the same event ID is safe against duplicate flow
  processing, subject to the flow’s crash semantics. Without that guarantee,
  move to `reconciliationRequired`; do not blindly resend.
- The flow should record an event ID and state before starting its Outlook
  action, and recognize duplicate requests. A flow that sees a prior completed
  event returns the prior outcome without sending again. If it sees an
  indeterminate in-progress event, it should report/reconcile rather than
  automatically send a second email.
- If the existing workflow can call back, define a private authenticated
  outcome callback (service identity or approved signature) containing
  `eventId`, `flowRunId`, `emailActionSucceeded|emailActionFailed`,
  timestamp, and a sanitized failure classification. The callback validates
  event identity and is idempotent. It is an internal delivery-status
  interface, not an admin notification endpoint.
- A known flow action failure callback is retried only when classified
  transient and when the flow’s event dedupe is functioning. Permanent errors
  go to `deadLetter`. Callback absence leaves the item `accepted` until the
  configured outcome deadline; then it requires reconciliation or an
  approved idempotent retry.
- The flow/Office 365 connector action succeeding is not proof of actual inbox
  delivery. Set `deliveryConfirmed` only if the company provides a separate
  trustworthy delivery signal. Otherwise `emailActionSucceeded` is the
  strongest recorded state.
- Do not claim exactly-once Outlook email. Even with deduplicated flow
  requests, an Outlook send may succeed just before the flow crashes before
  recording success. There is no transactional commit spanning Cosmos,
  Power Automate, and Outlook. The safe response to this ambiguity is
  reconciliation, not an unqualified retry.

The existing Power Automate workflow remains the only sender through Office
365 Outlook. Do not introduce Microsoft Graph as another sender. Power
Automate endpoint credentials remain server-side.

## 6. Employee display-name and department snapshots

| Approach | Benefits | Trade-offs |
|---|---|---|
| Snapshot display fields when comment is created | Preserves how the contributor was identified at that time; historical comment and department context remain stable; TV reads do not need a profile lookup. | Duplicates personal data onto each comment; department/name changes do not update history; snapshots need retention, correction, and offboarding/anonymization rules; public TV exposure must be approved. |
| Resolve current profile dynamically | Fewer copied profile fields; changes/offboarding can affect all displayed comments centrally; display policy is managed in one place. | Historical attribution changes when department/name changes; comment/display reads need profile resolution or a batch join; deleted/inactive profiles need a defined fallback; Cosmos has no cross-container join. |

**Recommendation:** use a minimal, approved snapshot of only the display name
and department fields that CCPBM explicitly authorizes for employee/community
and TV display. This best preserves historical meaning and avoids a profile
lookup for every TV comment. Keep the stable `authorEmployeeId` private and
never expose it in public DTOs. Derive initials from the approved display name;
do not persist extra identity attributes without approval.

This recommendation is conditional: the repository does not establish that
either name or department is approved for storage on comments or public TV
display. If approval is not granted, do not store or expose that field; use an
approved display policy instead. Define correction, department-change,
employment-termination, anonymization, and retention behavior before
implementation.

## 7. Required changes to the existing Phase 2 design draft

These are proposed amendments to
`docs/phase-2-cosmos-api-final-design.md`; that file remains unchanged until
approved.

1. **Idempotency:** replace the generic key guidance with scoped
   fingerprinting, deterministic content ID derivation, same-partition
   idempotency records, original response replay, and explicit retention
   behavior. Require keys for create/comment/publish POST operations.
2. **Reactions:** add active/versioned relationship records and immutable
   `reactionChange` events to `employeeState`; add `reactionAggregate` and
   per-relationship projection state to the existing `content` or `comments`
   partition. Keep existing API `likes` fields, but document their eventual
   consistency.
3. **Audit:** distinguish authoritative records, same-partition
   `auditIntent`, and projected `auditRecord`. Add deterministic IDs,
   at-least-once projection, reconciliation, and lag monitoring.
4. **Power Automate:** expand `deliveryState` to distinguish flow acceptance,
   Outlook action result, optional delivery confirmation, retry, dead letter,
   and ambiguous reconciliation. Do not equate HTTP acceptance with delivery.
5. **Employee profiles:** select minimal approved snapshots for comment
   display, conditional on privacy approval; keep employee identity private.
6. **Operational infrastructure:** provision a Cosmos change-feed lease
   container for reaction/audit processors (or an approved shared lease
   resource with unique prefixes). This is not a new THRIVE domain container.
7. **API contracts:** no route or DTO change is required for these decisions.
   Document `likes` as eventually consistent and preserve current
   viewer-specific `liked`/`favorite` fields. The internal Power Automate
   callback is conditional on the existing flow supporting it and is not a
   frontend/admin notification API.

## 8. Remaining decisions

1. What is the approved idempotency retention period, and may response
   snapshots be compacted while retaining a dedupe tombstone?
2. What key format/entropy and maximum length will clients use?
3. What API behavior should apply when a matching idempotency key is retried
   after the original response has expired or been redacted?
4. What is the expected reaction volume/hottest-target rate, and is temporary
   count lag acceptable to the UI? What lag alert threshold is appropriate?
5. How long must reaction-change records, projection markers, and inactive
   relationship records be retained?
6. Can the existing Power Automate flow durably dedupe event IDs, report flow
   run/action outcomes to the backend, and distinguish transient from
   permanent failures?
7. What is the manual owner/process for ambiguous Power Automate outcomes and
   dead-letter events?
8. Is an actual recipient-delivery confirmation available and approved? If
   not, confirm that `emailActionSucceeded` is the terminal observable state.
9. Are employee display name and department approved for comment snapshots
   and public TV display? What are correction, offboarding, anonymization,
   and retention rules?
10. Is the operational Cosmos lease container acceptable while preserving the
    five core domain containers?
11. The source ERD/specification remains absent from the repository. Provide
    it or confirm these documents as the architecture baseline.

## 9. Recommendation summary

- Use deterministic, actor/route-scoped idempotency keys and transactional
  same-partition records. Derive content IDs from the scoped key so content
  creation is retry-safe even though the client did not know the ID initially.
- Keep employee-specific reaction relationships authoritative. Project counts
  through the change feed into the existing content/comment partitions with
  per-relationship revisions and idempotent target-side state.
- Write audit intent with each audited source mutation, then project
  idempotently to `audit`; monitor lag and reconcile missing event IDs.
- Treat Power Automate acceptance, Outlook action success, and recipient
  delivery as separate facts. Use stable event IDs and flow dedupe; reconcile
  ambiguous sends instead of claiming exactly-once email.
- Prefer minimal approved profile snapshots for historical display, subject
  to explicit privacy approval and retention rules.
