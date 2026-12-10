# platform-ui — Known risks and security exceptions

## Operational risk

Mixed entry-point and asset versions can produce a blank page after a release. Compare the served HTML digest and failed asset URL with the published artifact manifest before invalidating caches.

## Exception status

The checked-in Trivy configuration scopes an applicability decision to a specific React Router package and lockfile. It also records scoped rules for browser publishable keys and the project license. Review the file and its history when any package, runtime mode or path changes. Obtain approval and review dates from the Security register.

## WAF IP allowlist exceptions

On 10 December 2026, a read-only review confirmed that a production regional AWS WAF web ACL contained an explicit IP-set Allow rule and had associations with load balancers and an API Gateway stage. The reviewed Platform UI CloudFront distribution had an associated web ACL. The regional rule is separate from that distribution. Confirm the actual distribution, web ACL and rule before attributing an exception to this site.

For each approved allowance, record the business purpose, environment, restricted IP-set reference, service owner, approving authority, review or expiry date and removal criteria in the restricted change record. Review the rule association and sampled metrics when closing it. Keep address entries in the WAF configuration.

## Accountability

The service owner tracks mitigation and closure evidence. Security maintains any formal acceptance, affected environment and artifact, compensating control, review date and expiry. Confirm current status in that register for the audit period.

## References and evidence

- [deploy/README.md](../deploy/README.md) · [deploy/site.py](../deploy/site.py)
- [.trivyignore.yaml](../.trivyignore.yaml)
- [Vulnerability and patch management](runbook-12-vulnerability-patch-management.md)
- [Restricted WAF configuration and associations](https://us-east-1.console.aws.amazon.com/wafv2/homev2/web-acls?region=us-east-1)
