# Security

Every change that touches a **trust boundary** goes through the `security-audit` skill (`.claude/skills/security-audit/`, from `cloudflare/security-audit-skill`). A trust boundary is anywhere a lower-trust principal (a visitor, a Client, a partner, a webhook sender, a browser) reaches something it must not own: an id, a file, a secret link, a payment, the consultant role, a document Stanzy signs.

## Steps

1. **Name the boundaries the change touches** from the list in *Rules* below.
2. **Review the change with the `security-audit` skill in guidance mode**: for each boundary, name the lower-trust principal, the input it controls, the control that should stop it, and the result if that control is missing. Source only: no live endpoints, no production data, no real credentials.
3. **Hold every rule** of each touched boundary. A new path to an existing effect (a second upload route, another procedure on the same record) gets the same control as the first.
4. **Add a regression test per rule you rely on**, beside the code (`__tests__/`): the lower-trust caller is refused, or the untrusted text stays inert.

Done when every rule of every touched boundary holds and each has a test that goes red without the control.

A **full audit** (all six phases, reports) runs only when the user asks for one. It writes outside the repo, to `~/security-audit-skill/stanzy_immigration_consulting.com/run-<N>/`. A new run reads the previous runs' `coverage-ledger.json` and `findings.json` first: runs are additive. Leads still open after run-1 are in that run's `NEEDS-VALIDATION.md`.

## Rules

### Access to a record

- A procedure or API route that takes an id resolves it through the owner helper for its record: `dossierFor` / `sectionFor` / `documentFor` (`dossiers/server/dossier-access.ts`), `invoiceFor`, `requestFor` / `editableRequest`, `meetingFor`, `ownConsultation`, `ownedBooking`, `ownedBy`. The helper derives the Dossier from the record, never from input.
- The consultant is checked with `consultantProcedure`, `requireConsultant` or `isConsultant`: role **and** a confirmed address. Write a new consultant check through one of these, never as an inline `role === 'CONSULTANT'`.
- A one-shot transition (sign, approve, accept, pay) claims its row with a conditional `updateMany` on the current status.

### Secret links and tokens

- A bearer secret lives only as long as its purpose. The Consultation hold secret works only while its Compte is unconfirmed; once a person can sign in, the session takes over.
- Rotating a link revokes what the old link granted (the Salle personnelle's « Nouveau lien » removes everyone admitted with it).
- Secrets come from `crypto` (`randomBytes`, `getRandomValues`, `randomUUID`), are stored hashed when they are looked up, and are scrubbed from Rollbar URLs (`reports/lib/rollbar-config.ts`).

### Uploads and stored files

- The server chooses the object key (`prepareEncryptedUpload`); recording checks it with `acceptEncryptedUpload`, under the exact folder of its purpose (`{ direct: true }` when sub-folders belong to something else, as Versions do).
- A refused upload is left in place: the key may belong to a file another row holds.
- A presigned PUT signs only method, key and expiry: size and type are re-checked when recorded, and readers bound what they load (`readObject(…, maxBytes)`).
- Decrypted files are served by `serveEncryptedFile` (`private, no-store`, `nosniff`, a type from the allowed enum).

### Untrusted text in trusted output

- A name or free text a Client typed reaches a document Stanzy signs or stamps only as one line (`oneLineName`, `features/auth/lib/account-name.ts`).
- CSV goes through `toCsv` (formula-leading cells stay text). HTML from stored content goes through `renderArticle`; e-mail HTML through `brand-email` (escaped).

### The browser

- The service worker (`public/sw.js`) keeps only public pages: never `/api/`, never a response marked `private` or `no-store`. Bump `CACHE_VERSION` when what it kept must go.
- Sign-out goes through `useCurrentAccount().signOut`, which detaches this device's Notifications and clears the page cache before ending the session.

### Work anonymous callers can trigger

- A public mutation gets `humanOnly` **and** a line in `docs/ops/firewall-rules.json` (applied with `scripts/apply-firewall-rules.sh`); BotID lets requests through when it errors.
- Server-side calls to Better Auth (`auth.api.*`, `internalAdapter`) skip its rate limiter: the firewall rule is their limit.
- tRPC batches stay at 20 calls (`maxBatchSize` in the route, `maxItems` in the client).
- Push subscriptions pass `pushSubscriptionInput` (allowed hosts, real key shapes).

### Webhooks, cron and CI

- A webhook is trusted only after its signature check, and the state it reports is re-read from the provider (SasPay `verify`) before anything changes.
- Cron routes check `isCronCall` and refuse without `CRON_SECRET`.
- A workflow gives a secret to the step that needs it, not the job; a job that installs unpinned packages holds no secret.
