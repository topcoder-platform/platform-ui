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

## Proposed recovery objectives

**RTO 1 hour. RPO one known-good published release.** Measure the interval from loss of service until restored HTML resolves its hashed assets and a designated signed-in route succeeds. Resolve the recovery point to the object versions in the deployment receipt.

These are engineering targets for owner review. A timed exercise is required to establish achieved recovery.

## Evidence reviewed

Read-only production inventory at 05:43 UTC on 10 December 2026. S3 versioning was enabled on the configured production site bucket. Prior versions existed for index.html, gigs/index.html and asset-manifest.json. The inventory establishes rollback material. The exercise must also check the corresponding assets, browser configuration and CloudFront response.

## Restore exercise and acceptance

Record the exercise date, cutoff, selected recovery point, elapsed recovery time, measured data loss, validation result and service-owner decision. The reviewed records did not establish a completed service-level restore exercise or an approved RTO or RPO. Retain the restore transcript and approval in the restricted audit case.

## References and evidence

- [deploy/README.md](../deploy/README.md) · [deploy/site.py](../deploy/site.py) · [src/index.tsx](../src/index.tsx)
- [Deployment and rollback](runbook-10-deployment-rollback.md)
- [Restricted infrastructure evidence](https://github.com/topcoder-platform/v6-services-iac/blob/dee28e8a34b08f5c049c863f49560f96f01b7ae7/services/platform-ui/deploy/prod-first-release.json)
- [Restricted S3 object versions](https://us-east-1.console.aws.amazon.com/s3/home?region=us-east-1)
