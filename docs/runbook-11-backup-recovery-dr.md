# platform-ui — Backup, recovery and disaster recovery

## Recovery unit

Use the deployment receipt and retained S3 versions to recover entry points and their associated immutable assets. Validate CloudFront propagation, the /gigs alias, authentication and an API-backed route.

## Recovery-point selection and exercise

1. Use S3 versioning and release receipts for the static artifacts. Collect separately the version and digest of the browser configuration needed to reproduce the release.
2. Recover into an isolated target under the incident owner. Suppress production side effects and preserve the original resources during validation.
3. Record the restored object versions, elapsed recovery time and verified public HTML digest. The incident owner authorizes cutover after validating the entry points and their referenced assets.

## Read-only recovery evidence

Compare returned version IDs and timestamps with the release receipt. Check the manifest and /gigs/index.html versions as well as the root entry point.

```bash
aws s3api get-bucket-versioning --bucket "$SITE_BUCKET"
aws s3api list-object-versions --bucket "$SITE_BUCKET" --prefix index.html \
  --query 'Versions[?Key==`"index.html"`].[VersionId,LastModified,IsLatest]'
```

For a regional outage, the incident commander and data owners must verify recoverable copies, keys, identity settings and dependencies in the proposed recovery region before directing traffic there. Regional failover capability and achieved recovery times require a recorded exercise.

## Audit evidence outstanding

An approved recovery time objective (RTO), recovery point objective (RPO), retention settings and a dated restore exercise are needed to assess this procedure. Link the service owner’s approved objectives and the latest recovery receipt in the restricted audit record. An image deployment or passing health check alone cannot establish data recoverability.

## References and evidence

- [deploy/README.md](../deploy/README.md) · [deploy/site.py](../deploy/site.py) · [src/index.tsx](../src/index.tsx)
- [Deployment and rollback](runbook-10-deployment-rollback.md)
- [Restricted infrastructure evidence](https://github.com/topcoder-platform/v6-services-iac/blob/dee28e8a34b08f5c049c863f49560f96f01b7ae7/services/platform-ui/deploy/prod-first-release.json)
