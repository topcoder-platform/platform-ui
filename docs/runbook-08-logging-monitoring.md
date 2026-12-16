# platform-ui — Logging and monitoring

The publish job waits for CloudFront invalidation and compares public HTML with the approved digest. A successful HTML check covers the entry point. API-backed routes also depend on their owning services.

Compare the published HTML digest and referenced assets with the release receipt. Track CloudFront errors separately from API failures observed by an authenticated browser.

## Locating and preserving evidence

Use the CloudFront distribution and deployment receipt for the S3 origin selected by the production manifest. For browser exceptions record route, bundle revision and HTTP status. Sanitize headers and URL parameters before exporting a trace.

Capture a narrow UTC interval, revision, status trend and redacted event reference. Confirm alarm routing, thresholds and log retention against the active production configuration when supplying audit evidence.

## References and evidence

- [deploy/site.py](../deploy/site.py)
- [deploy/README.md](../deploy/README.md) · [deploy/site.py](../deploy/site.py)
- [Production target selection](https://github.com/topcoder-platform/platform-ui/blob/ab1081bf67a2dc3c57061fbca467d138aeba40a0/deploy/prod.json)
