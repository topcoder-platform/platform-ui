# platform-ui — Secrets and certificate management

The build role reads a pinned browser-config object version and verifies its digest. Treat every bundled value as publicly readable. The OIDC publish role writes site objects and invalidates CloudFront. Edge certificate renewal belongs to the distribution's certificate owner.

## Rotation and verification

Change browser configuration by publishing a reviewed object version and updating the approved digest. Rebuild the site and verify the configuration digest in the build metadata. For edge TLS, check the approved hostname, certificate validity and renewal status against the distribution.

Attach the approved rotation record, UTC change time and post-change verification to the restricted audit case. The rotation interval and next due date require the custodian’s current record.

## References and evidence

- [deploy/README.md](../deploy/README.md) · [deploy/site.py](../deploy/site.py)
- [src/libs/core/lib/auth](../src/libs/core/lib/auth)
- [Production target selection](https://github.com/topcoder-platform/platform-ui/blob/ab1081bf67a2dc3c57061fbca467d138aeba40a0/deploy/prod.json)
- [Restricted infrastructure evidence](https://github.com/topcoder-platform/v6-services-iac/blob/dee28e8a34b08f5c049c863f49560f96f01b7ae7/services/platform-ui/deploy/prod-first-release.json)
