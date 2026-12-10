# platform-ui — L1 troubleshooting guide

## Initial triage

1. Record the UTC onset, affected operation, observed status and scope of impact. Identify the last successful request or event without collecting its payload.
2. Compare public index.html and the referenced hashed assets with the release receipt. Check whether other routes or users see the same failure.
3. Compare the published HTML digest and referenced assets with the release receipt. Track CloudFront errors separately from API failures observed by an authenticated browser.

## Blank route or stale assets after publication

Mixed entry-point and asset versions can produce a blank page after a release. Compare the served HTML digest and failed asset URL with the published artifact manifest before invalidating caches.

If the affected state remains ambiguous, escalate to the service on-call with the revision, time window, correlation reference and dependency observations. Route suspected disclosure or incorrect authorization to Security through the restricted incident channel. Leave write retries, replay and rollback with the incident owner.

## References and evidence

- [deploy/site.py](../deploy/site.py)
- [deploy/README.md](../deploy/README.md) · [deploy/site.py](../deploy/site.py) · [src/index.tsx](../src/index.tsx)
- [Logging and monitoring](runbook-08-logging-monitoring.md)
- [Deployment and rollback](runbook-10-deployment-rollback.md)
