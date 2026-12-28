    // SPA deep links: serve the root shell straight from the edge instead of via
    // an S3 403 and the distribution's error page. Only the last path segment is
    // checked, so /profiles/a.b/x is an app route and /static/js/x.js is a file.
    // Files keep their key; a missing file and an extension-looking route such as
    // a dotted handle still reach the 403/404 -> /index.html fallback.
    if (request.uri.lastIndexOf('.') < request.uri.lastIndexOf('/') + 1) {
        request.uri = '/index.html';
    }
