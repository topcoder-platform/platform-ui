const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const fragment = fs.readFileSync(path.join(__dirname, 'platform-host-fragment.js'), 'utf8');
const route = vm.runInNewContext('(function(request){' + fragment + '\nreturn request;})');
const ctx = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../sales/dev-viewer-request.js'), 'utf8'), ctx);

/** Invokes the composed dev viewer-request function for one host and URI. */
function dev(host, uri) {
    const request = { uri, headers: { host: { value: host } }, querystring: {} };
    return ctx.handler({ request });
}

test('rewrites extension-less app routes to the root shell', () => {
    for (const uri of ['/', '/jmgasper', '/jmgasper/', '/projects/123/edit', '/a.b/c',
        '/active-challenges/abc-123/challenge-details', '/gigs/xyz', '/storybook/']) {
        assert.equal(route({ uri }).uri, '/index.html', uri);
    }
});

test('leaves files, including missing ones, to S3 and the error fallback', () => {
    for (const uri of ['/index.html', '/static/js/main.123.js', '/favicon.png', '/manifest.json',
        '/robots.txt', '/contact-app/index.html', '/statistics/index.html', '/first.last',
        '/static/js/missing.js', '/gigs/index.html']) {
        assert.equal(route({ uri }).uri, uri, uri);
    }
});

test('composed dev function keeps host-specific shells, redirects and assets', () => {
    assert.equal(dev('profiles.topcoder-dev.com', '/jmgasper').uri, '/index.html');
    assert.equal(dev('work.topcoder-dev.com:443', '/projects').uri, '/index.html');
    assert.equal(dev('profiles.topcoder-dev.com', '/static/js/main.js').uri, '/static/js/main.js');
    assert.equal(dev('contact.topcoder-dev.com', '/').uri, '/contact-app/index.html');
    assert.equal(dev('account-settings.topcoder-dev.com', '/settings').uri, '/accounts-preferences-app/index.html');
    assert.equal(dev('statistics.topcoder-dev.com', '/members').uri, '/statistics/index.html');
    assert.equal(dev('timeline.topcoder-dev.com', '/').uri, '/timeline-wall/index.html');
    assert.equal(dev('topgear.topcoder-dev.com', '/challenges').statusCode, 302);
    assert.equal(dev('academy.topcoder-dev.com', '/learn').statusCode, 301);
});
