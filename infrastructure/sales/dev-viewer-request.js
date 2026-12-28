/**
 * Routes the Contact and Accounts dev hosts to their isolated S3 shells.
 * Topgear redirects its legacy challenge listing; Sales and other hosts use the shared root build deployed by CircleCI.
 * Extension-less app routes on the shared build are rewritten to /index.html (infrastructure/spa-routing).
 * @param {Object} event CloudFront viewer-request event containing the URI and Host header.
 * @returns {Object} Request with an app-specific SPA fallback; assets and unrelated hosts are preserved.
 * @throws No exceptions for valid CloudFront request events; performs no network I/O.
 */
function handler(event) {
    var request = event.request;
    var host = request.headers.host ? request.headers.host.value.toLowerCase() : '';
    // Academy course delivery is retired. Platform UI still renders earned certificates.
    var academyHost = host.replace(/:443$/, '');
    var academyMatch = /^(academy|platform-ui|platform-mvp)\.(topcoder(?:-dev)?\.com)$/.exec(academyHost);
    if (academyMatch) {
        var academyPath = request.uri;
        var legacyLearn = /^\/learn\//i.test(academyPath);
        var platformAcademy = /^\/academy(?:\/|$)/i.test(academyPath);
        if (academyMatch[1] === 'academy' || legacyLearn || platformAcademy) {
            if (legacyLearn || platformAcademy) academyPath = academyPath.replace(/^\/(?:learn|academy)/i, '');
            if (legacyLearn && /^\/[^/]+\/?$/.test(academyPath)) academyPath = '/certificate' + academyPath;
            var isAward = /^\/certificate\/[^/]+\/?$/i.test(academyPath)
                || /^\/[^/]+\/[^/]+\/(?:completed|certificate|[^/]+\/certificate)\/?$/i.test(academyPath)
                || /^\/tca-certifications\/[^/]+\/[^/]+\/certification\/?$/i.test(academyPath);
            var domain = academyMatch[2];
            var location = 'https://' + domain + '/';
            if (isAward) {
                if (academyMatch[1] === 'platform-ui' && platformAcademy) return request;
                location = 'https://platform-ui.' + domain + '/academy' + academyPath;
                var parts = [];
                var query = request.querystring || {};
                Object.keys(query).forEach(function (key) {
                    (query[key].multiValue || [query[key]]).forEach(function (entry) {
                        parts.push(key + '=' + entry.value);
                    });
                });
                if (parts.length) location += '?' + parts.join('&');
            }
            return {
                statusCode: 301,
                statusDescription: 'Moved Permanently',
                headers: {
                    location: { value: location },
                    'cache-control': { value: 'public, max-age=300' }
                }
            };
        }
    }
    // Public statistics shell; keep shared assets and all other hosts unchanged.
    if (host === 'statistics.topcoder-dev.com' || host === 'statistics.topcoder.com'
        || host === 'statistics.topcoder-dev.com:443' || host === 'statistics.topcoder.com:443') {
        if (request.uri.indexOf('/static/') === 0
            || ['/global.css', '/favicon.png', '/manifest.json', '/logo_512x512.png', '/robots.txt'].indexOf(request.uri) !== -1) {
            return request;
        }
        request.uri = '/statistics/index.html';
        return request;
    }

    // Timeline Wall owns this host; other platform sub-apps keep their existing behavior.
    if (host === 'timeline.topcoder-dev.com' || host === 'timeline.topcoder-dev.com:443') {
        if (request.uri.indexOf('/static/') === 0
            || request.uri.indexOf('/timeline-wall-preview/') === 0
            || ['/global.css', '/favicon.png', '/manifest.json', '/logo_512x512.png', '/robots.txt'].indexOf(request.uri) !== -1) {
            return request;
        }
        request.uri = '/timeline-wall/index.html';
        return request;
    }
    if ((host === 'topgear.topcoder-dev.com' || host === 'topgear.topcoder-dev.com:443')
        && (request.uri === '/challenges' || request.uri === '/challenges/')) {
        var query = [];
        var params = request.querystring || {};
        Object.keys(params).forEach(function (key) {
            var values = params[key].multiValue || [params[key]];
            values.forEach(function (item) {
                // CloudFront preserves the incoming percent encoding.
                query.push(key + '=' + item.value);
            });
        });
        return {
            statusCode: 302,
            statusDescription: 'Found',
            headers: {
                location: { value: '/opportunities/challenge' + (query.length ? '?' + query.join('&') : '') },
                'cache-control': { value: 'no-store' }
            }
        };
    }
    var prefix = '';
    if (host === 'contact.topcoder-dev.com' || host === 'contact.topcoder-dev.com:443') {
        prefix = '/contact-app/';
    } else if (host === 'account-settings.topcoder-dev.com' || host === 'account-settings.topcoder-dev.com:443') {
        // Keep shared assets available to Accounts pages opened before its isolated deployment.
        if (request.uri.indexOf('/static/') === 0
            || ['/global.css', '/favicon.png', '/manifest.json', '/logo_512x512.png', '/robots.txt'].indexOf(request.uri) !== -1) {
            return request;
        }
        prefix = '/accounts-preferences-app/';
    }
    if (prefix && request.uri.indexOf(prefix) !== 0) {
        request.uri = prefix + 'index.html';
    }
    // SPA deep links: serve the root shell straight from the edge instead of via
    // an S3 403 and the distribution's error page. Only the last path segment is
    // checked, so /profiles/a.b/x is an app route and /static/js/x.js is a file.
    // Files keep their key; a missing file and an extension-looking route such as
    // a dotted handle still reach the 403/404 -> /index.html fallback.
    if (request.uri.lastIndexOf('.') < request.uri.lastIndexOf('/') + 1) {
        request.uri = '/index.html';
    }
    return request;
}
