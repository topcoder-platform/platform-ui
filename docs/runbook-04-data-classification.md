# platform-ui — Data flow and classification

## Personally identifiable information (PII)

**Browser profile and workforce data.** Depending on the signed-in user and route, the browser receives or renders names, handles, member IDs, email, phone numbers, street addresses and profile photos. Engagement applications also handle CV uploads and résumé links. Treat form state, network traces, screenshots and downloaded documents as PII-bearing when they contain these fields. [user-profile.model.ts](../src/libs/core/lib/profile/user-profile.model.ts) · [CvUploadField.tsx](../src/apps/engagements/src/pages/application-form/components/CvUploadField.tsx) · [Application.model.ts](../src/apps/engagements/src/lib/models/Application.model.ts)

**Wallet and delivery boundaries.** The Wallet view handles member-linked balances, withdrawal method type, tax-form setup and identity-verification status. Domain APIs and upload destinations govern access to the records and files. Keep these values out of public static bundles, browser configuration and shared diagnostic captures. [WalletDetails.ts](../src/apps/wallet/src/lib/models/WalletDetails.ts) · [README.md](../deploy/README.md)

## Data in motion

CloudFront serves the HTML entry point and its hashed JavaScript and CSS dependencies. The router selects the requested sub-application and initializes its session. The browser requests data from the owning APIs. Route visibility guides navigation, while each API enforces permission on its own resources.

| Boundary | Data or operation | Handling |
| --- | --- | --- |
| Business data | Public bundles and browser configuration, session tokens, form input and API responses | Public artifacts and restricted user-session data. |
| Versioned S3 origin and CloudFront | Built scripts, styles, HTML and reviewed browser configuration | Assume distributed artifacts can be read by any recipient. Keep server credentials out of the build inputs. |
| Browser and owning APIs | Session bearer tokens, form contents and member-specific responses | Send protected requests only to their configured API origin and redact browser traces before sharing. |
| Diagnostic record | Time, operation, status and redacted correlation reference | Internal operational data. Restrict access to any identifier that can be joined back to a person. |
| Authentication boundary | Credentials, tokens and signed capabilities used by this workload | Restricted. Keep values out of URLs shared for support, exports and scan evidence. |

## Persistence and disclosure

Authentication helpers manage the browser session and bearer-token use. A visible or hidden route is a presentation decision. The owning API makes the authorization decision for each request.

Use the classifications above as engineering handling guidance. The data owner supplies the applicable retention period and deletion schedule for each production store and export.

## References and evidence

- [deploy/README.md](../deploy/README.md) · [deploy/site.py](../deploy/site.py) · [src/index.tsx](../src/index.tsx)
- [Architecture diagram](runbook-02-architecture.md)
- [Backup, recovery and disaster recovery](runbook-11-backup-recovery-dr.md)
