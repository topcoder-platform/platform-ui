# platform-ui — Authentication and authorization

## Trust decision

Authentication helpers manage the browser session and bearer-token use. A visible or hidden route is a presentation decision. The owning API makes the authorization decision for each request.

## Verification

For an authorized test identity, compare the requested operation, caller class and target resource with the policy in the linked implementation. Verify an allowed case and the corresponding denial in a controlled environment. Retain the policy revision and outcome. Omit credentials, raw claims and personal identifiers from audit evidence.

## References and evidence

- [src/libs/core/lib/auth](../src/libs/core/lib/auth) · [src/libs/core/lib/xhr](../src/libs/core/lib/xhr)
- [Data flow and classification](runbook-04-data-classification.md)
