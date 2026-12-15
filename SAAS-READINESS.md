# Aurora Studio 6.0.2 — release candidate (local-first editor)
Existing projects use localStorage and IndexedDB. Keep the original hostname; do not migrate or clear storage. Cross-tab writes now compare the last observed persisted snapshot and block detected conflicts; this is not a transactional server lock. Recovery JSON contains project metadata, not IndexedDB media. Use per-project .aurora backup for portable media.

## Release gate
Require successful brand, workspace, gallery, UX regression and release checks in GitHub Actions on the exact commit. Deployment READY is not a test result. Keep prior stable deployment and do not claim full SaaS readiness from a static editor.

## Commercial SaaS blockers
- Server-side identity, session handling, account recovery and tenant authorization.
- Database and object storage with tenant isolation, versioning, quotas, cloud backup and tested restoration; explicit opt-in local project import.
- Subscription billing and signed webhook verification, idempotent plan entitlements, cancellation and invoices.
- Privacy policy, terms, LGPD rights, retention/deletion and support.
- Security review, XSS and upload review, dependency/asset license review, incident monitoring, load and cross-browser tests.
- Server-side authorization for every resource, tests for cross-account access, and staging before production billing.

No authentication, billing or cloud persistence is provided by this release. Do not accept paying users until the blockers are resolved.
