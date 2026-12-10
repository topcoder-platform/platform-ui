# platform-ui — Service flow

## Processing sequence

1. CloudFront serves the HTML entry point and its hashed JavaScript and CSS dependencies. The router selects the requested sub-application and initializes its session.
2. The browser requests data from the owning APIs. Route visibility guides navigation, while each API enforces permission on its own resources.

## Failure at the boundary

Mixed entry-point and asset versions can produce a blank page after a release. Compare the served HTML digest and failed asset URL with the published artifact manifest before invalidating caches.

Compare the published HTML digest and referenced assets with the release receipt. Track CloudFront errors separately from API failures observed by an authenticated browser.

## References and evidence

- [deploy/README.md](../deploy/README.md) · [deploy/site.py](../deploy/site.py) · [src/index.tsx](../src/index.tsx)
- [L1 troubleshooting guide](runbook-09-l1-troubleshooting.md)
