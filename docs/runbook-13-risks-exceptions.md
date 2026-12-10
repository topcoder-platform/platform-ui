# platform-ui — Known risks and security exceptions

## Operational risk

Mixed entry-point and asset versions can produce a blank page after a release. Compare the served HTML digest and failed asset URL with the published artifact manifest before invalidating caches.

## Exception status

The checked-in Trivy configuration scopes an applicability decision to a specific React Router package and lockfile. It also records scoped rules for browser publishable keys and the project license. Review the file and its history when any package, runtime mode or path changes. Obtain approval and review dates from the Security register.

## Accountability

The service owner tracks mitigation and closure evidence. Security maintains any formal acceptance, affected environment and artifact, compensating control, review date and expiry. Confirm current status in that register for the audit period.

## References and evidence

- [deploy/README.md](../deploy/README.md) · [deploy/site.py](../deploy/site.py)
- [.trivyignore.yaml](../.trivyignore.yaml)
- [Vulnerability and patch management](runbook-12-vulnerability-patch-management.md)
