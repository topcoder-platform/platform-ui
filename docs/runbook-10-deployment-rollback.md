# platform-ui — Deployment and rollback

## Production promotion

1. Merge the reviewed release to master. CircleCI validates the source, loads the pinned browser configuration and builds an artifact manifest.
2. After approve-prod, the publish job verifies digests and the destination, uploads assets first, then publishes the manifest and entry points.
3. Check invalidation completion, public HTML digest and the stored receipt. Verify an API-backed route using an approved test account.

## Rollback decision and verification

If publication fails after entry-point changes begin, the deployer attempts to restore prior entry points and invalidate again. For an operator-led rollback, recover the previously recorded object versions through the approved site procedure, invalidate affected paths and verify their digests and referenced assets.

## References and evidence

- [Production workflow](https://github.com/topcoder-platform/platform-ui/blob/ab1081bf67a2dc3c57061fbca467d138aeba40a0/.circleci/config.yml) · [Production target selection](https://github.com/topcoder-platform/platform-ui/blob/ab1081bf67a2dc3c57061fbca467d138aeba40a0/deploy/prod.json) · [Production deployment job](https://app.circleci.com/workflow/bf29bf86-3516-432a-a231-4d6102aafc4e/job/4d9ce47e-4507-48d9-97b6-9578b973ade1) · [Merged production PR](https://github.com/topcoder-platform/platform-ui/pull/2704)
- [deploy/README.md](../deploy/README.md) · [deploy/site.py](../deploy/site.py)
- [deploy/site.py](../deploy/site.py)
