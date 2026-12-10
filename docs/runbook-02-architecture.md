# platform-ui — Architecture diagram

Hosts Topcoder's browser applications as a versioned static site. The browser executes the bundle and calls APIs under the signed-in user's identity.

```mermaid
flowchart LR
    origin["Versioned S3 origin"] -->|"HTML and hashed assets"| cdn["CloudFront"]
    cdn -->|"HTTPS"| browser["Platform UI in browser"]
    browser -->|"Bearer-authenticated requests"| api["Domain APIs"]
    browser -->|"Published content"| cms["CMS delivery"]
    ci["CircleCI publish job"] -->|"Verified release artifact"| origin
```

The release publishes a static artifact to versioned S3 and distributes it through CloudFront.

## References and evidence

- [deploy/README.md](../deploy/README.md) · [deploy/site.py](../deploy/site.py) · [src/index.tsx](../src/index.tsx)
- [Production target selection](https://github.com/topcoder-platform/platform-ui/blob/ab1081bf67a2dc3c57061fbca467d138aeba40a0/deploy/prod.json)
- [Restricted infrastructure evidence](https://github.com/topcoder-platform/v6-services-iac/blob/dee28e8a34b08f5c049c863f49560f96f01b7ae7/services/platform-ui/deploy/prod-first-release.json)
