# platform-ui — Service overview

Hosts Topcoder's browser applications as a versioned static site. The browser executes the bundle and calls APIs under the signed-in user's identity.

The release publishes a static artifact to versioned S3 and distributes it through CloudFront.

Reviewed against [`dev@d67afb81`](https://github.com/topcoder-platform/platform-ui/tree/d67afb815083c3c7d970bcd3c6802f360dfb19ab) and [`master@ab1081bf`](https://github.com/topcoder-platform/platform-ui/tree/ab1081bf67a2dc3c57061fbca467d138aeba40a0) on 10 December 2026. The release job identifies the artifact deployed for a particular run.

## Runbook

- [Architecture diagram](runbook-02-architecture.md)
- [Service flow](runbook-03-service-flow.md)
- [Data flow and classification](runbook-04-data-classification.md)
- [API and Swagger reference](runbook-05-api-reference.md)
- [Authentication and authorization](runbook-06-authentication-authorization.md)
- [Secrets and certificate management](runbook-07-secrets-certificates.md)
- [Logging and monitoring](runbook-08-logging-monitoring.md)
- [L1 troubleshooting guide](runbook-09-l1-troubleshooting.md)
- [Deployment and rollback](runbook-10-deployment-rollback.md)
- [Backup, recovery and disaster recovery](runbook-11-backup-recovery-dr.md)
- [Vulnerability and patch management](runbook-12-vulnerability-patch-management.md)
- [Known risks and security exceptions](runbook-13-risks-exceptions.md)

## References and evidence

- [README.md](../README.md) · [.nvmrc](../.nvmrc)
- [Production workflow](https://github.com/topcoder-platform/platform-ui/blob/ab1081bf67a2dc3c57061fbca467d138aeba40a0/.circleci/config.yml) · [Production target selection](https://github.com/topcoder-platform/platform-ui/blob/ab1081bf67a2dc3c57061fbca467d138aeba40a0/deploy/prod.json) · [Production deployment job](https://app.circleci.com/workflow/bf29bf86-3516-432a-a231-4d6102aafc4e/job/4d9ce47e-4507-48d9-97b6-9578b973ade1) · [Merged production PR](https://github.com/topcoder-platform/platform-ui/pull/2704)
