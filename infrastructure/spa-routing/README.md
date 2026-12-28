# SPA route rewrite

Platform UI deep links such as `profiles.<domain>/<handle>` or `work.<domain>/projects`
have no S3 object. Without this rewrite, S3 answers 403, CloudFront fetches the
`403/404 -> /index.html` custom error page, and every deep link comes back as
`X-Cache: Error from cloudfront` with a 0.7-1.4 s TTFB, cold or warm.

`platform-host-fragment.js` rewrites any URI whose last path segment has no `.`
to `/index.html` in the viewer-request function. All deep links then share the
edge-cached shell. The HTML entry points are uploaded with
`max-age=0,s-maxage=300,must-revalidate` (see `deploy/site.py`). Browsers still
revalidate on every load, CloudFront serves the shell from the edge for up to
five minutes, and each release's `/*` invalidation clears it.

Files keep their key. The custom error responses stay as the fallback for
missing files and for routes whose last segment contains a dot (for example a
handle such as `first.last`); those still take the slower error path. No object
in the bucket is extension-less, so the rewrite cannot shadow a real file.

| Environment | Function | Distribution |
| --- | --- | --- |
| dev | `platform-sales-dev-viewer-request` (mirrored in `../sales/dev-viewer-request.js`) | `EFA7R1KH3UX5M` |
| prod | `platform-topgear-prod-viewer-request` (not yet applied) | `EE83GX7FG0PB8` |

The fragment belongs at the end of the shared function, after the host-specific
shells (Contact, Accounts, Statistics, Timeline) and redirects, immediately
before the final `return request;`. Start from the function's current live code,
run `node --test infrastructure/*/routing.test.cjs`, test the composed code with
`aws cloudfront test-function` on the DEVELOPMENT stage, then publish.

Measured in dev on 2026-12-28: warm deep links went from 0.70-1.34 s
(`Error from cloudfront`) to 0.05-0.06 s (`Hit from cloudfront`).

Rollback: remove the fragment and publish with the current ETag. Restoring
`NO_CACHE` for the HTML entries in `deploy/site.py` is independent of the rewrite.
