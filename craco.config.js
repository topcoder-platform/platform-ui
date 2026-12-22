const path = require('path');
const CracoCSSModules = require('craco-css-modules');
const CracoEnvPlugin = require('craco-plugin-env')
const BabelRcPlugin = require('@jackwilsdon/craco-use-babelrc');

const isProd = process.env.APPMODE === "production";
const nodeModulesWatchIgnore = '**/node_modules/**';
const watchPollInterval = 1000;

/**
 * Appends the node_modules ignore pattern to an existing watch ignore config.
 *
 * @param {RegExp|string|Array<RegExp|string>|undefined} ignored - Existing ignore config from webpack or dev server watches.
 * @returns {Array<RegExp|string>} Watch ignore config with node_modules excluded. Used by CRACO watch overrides.
 * @throws This function does not throw.
 */
function withNodeModulesWatchIgnore(ignored) {
    return [
        ...(Array.isArray(ignored) ? ignored : ignored ? [ignored] : []),
        nodeModulesWatchIgnore,
    ];
}

/**
 * Converts CRA's webpack-dev-server v4 hook registrations into v5 middleware entries.
 *
 * @param {Function|undefined} hook - Legacy CRA middleware hook.
 * @param {object} devServer - Active webpack-dev-server instance.
 * @param {string} namePrefix - Stable prefix used for middleware diagnostics.
 * @returns {Array<object>} Middleware entries accepted by webpack-dev-server v5.
 */
function collectLegacyMiddlewares(hook, devServer, namePrefix) {
    if (!hook) {
        return [];
    }

    const originalApp = devServer.app;
    const appProxy = Object.create(originalApp);
    const registrations = [];

    appProxy.use = (...args) => {
        registrations.push(args);
        return appProxy;
    };

    devServer.app = appProxy;
    try {
        hook(devServer);
    } finally {
        devServer.app = originalApp;
    }

    return registrations.flatMap((registration, registrationIndex) => {
        const args = [...registration];
        const path = typeof args[0] === 'string' ? args.shift() : undefined;

        return args.map((middleware, middlewareIndex) => ({
            name: `${namePrefix}-${registrationIndex}-${middlewareIndex}`,
            ...(path ? { path } : {}),
            middleware,
        }));
    });
}

/**
 * Preserves CRA's dev-server static config while disabling public asset watches.
 *
 * @param {object} devServerConfig - CRA webpack-dev-server config passed through CRACO for yarn start.
 * @returns {object} Dev-server config that serves public assets without consuming file watchers for them.
 * @throws This function does not throw.
 */
function configureDevServer(devServerConfig) {
    const {
        https,
        onAfterSetupMiddleware,
        onBeforeSetupMiddleware,
        setupMiddlewares,
        ...supportedConfig
    } = devServerConfig;
    const staticConfig = devServerConfig.static || {};

    return {
        ...supportedConfig,
        ...(https ? {
            server: {
                type: 'https',
                options: typeof https === 'object' ? https : {},
            },
        } : {}),
        static: {
            ...staticConfig,
            watch: false,
        },
        setupMiddlewares: (middlewares, devServer) => {
            // CRA 5 still calls the webpack-dev-server v4 shutdown method.
            if (!devServer.close && devServer.stopCallback) {
                devServer.close = devServer.stopCallback.bind(devServer);
            }

            const configuredMiddlewares = setupMiddlewares
                ? setupMiddlewares(middlewares, devServer)
                : middlewares;
            const beforeMiddlewares = collectLegacyMiddlewares(
                onBeforeSetupMiddleware,
                devServer,
                'cra-before-setup',
            );
            const afterMiddlewares = collectLegacyMiddlewares(
                onAfterSetupMiddleware,
                devServer,
                'cra-after-setup',
            );

            return [
                ...beforeMiddlewares,
                ...configuredMiddlewares,
                ...afterMiddlewares,
            ];
        },
    };
}

/**
 * Splits production JS into a runtime chunk, npm vendor chunks and the app chunk.
 *
 * The runtime holds the chunk-hash map, so keeping it separate lets the vendor
 * and app chunks stay cached across deploys that only change lazily loaded code.
 * HtmlWebpackPlugin injects every initial chunk into index.html, and deploy/site.py
 * uploads all of static/ and promotes index.html, so nothing depends on main.js alone.
 * Only JavaScript modules are moved into vendor chunks so the extracted CSS keeps
 * its current order in main.css.
 *
 * @param {object} webpackConfig - CRA webpack config passed through CRACO.
 * @returns {object} Optimization config; unchanged outside production builds.
 */
function configureOptimization(webpackConfig) {
    if (webpackConfig.mode !== 'production') {
        return webpackConfig.optimization;
    }

    return {
        ...webpackConfig.optimization,
        runtimeChunk: 'single',
        splitChunks: {
            chunks: 'all',
            cacheGroups: {
                defaultVendors: {
                    test: /[\\/]node_modules[\\/]/,
                    type: /^javascript\//,
                    priority: -10,
                    reuseExistingChunk: true,
                },
            },
        },
    };
}

/**
 * Preserves CRA's webpack config while polling watch mode and ignoring node_modules.
 *
 * @param {object} webpackConfig - CRA webpack config passed through CRACO.
 * @returns {object} Webpack config with polling enabled and node_modules excluded from watchOptions.
 * @throws This function does not throw.
 */
function configureWebpack(webpackConfig) {
    return {
        ...webpackConfig,
        optimization: configureOptimization(webpackConfig),
        watchOptions: {
            ...webpackConfig.watchOptions,
            ignored: withNodeModulesWatchIgnore(webpackConfig.watchOptions?.ignored),
            poll: watchPollInterval,
        },
    };
}

function getModeName() {
    const index = process.argv.indexOf('--mode');
    return index === -1 ? '' : process.argv[index + 1] || ''
}

console.log({buildMode: getModeName()});

const localIdentName = isProd
    ? "[hash:base64:6]"
    : "[name]_[local]__[hash:base64:6]";

const resolve = dir => path.resolve(__dirname, dir);

module.exports = {
    jest: {
        /**
         * Enables CMS Markdown integration tests while retaining CRA's Jest defaults.
         * @param {object} jestConfig - CRA test configuration supplied by CRACO.
         * @returns {object} Jest configuration that transforms the Markdown ESM dependencies.
         * @throws Does not throw.
         */
        configure: (jestConfig) => ({
            ...jestConfig,
            // Exercise the real CMS Markdown renderer and its ESM plugins in Jest 27.
            transformIgnorePatterns: [
                '/node_modules/(?!(?:'
                + 'react-markdown|rehype-[^/]+|remark-[^/]+|unified|'
                + 'hast-util-[^/]+|hastscript|mdast-util-[^/]+|micromark[^/]*|'
                + 'unist-util-[^/]+|vfile[^/]*|bail|ccount|character-entities|'
                + 'comma-separated-tokens|decode-named-character-reference|devlop|'
                + 'escape-string-regexp|html-void-elements|is-plain-obj|longest-streak|'
                + 'markdown-table|property-information|space-separated-tokens|'
                + 'trim-lines|trough|web-namespaces|zwitch|@ungap/structured-clone'
                + ')/).+\\.(js|jsx|mjs|cjs|ts|tsx)$',
                '^.+\\.module\\.(css|sass|scss)$',
            ],
            moduleNameMapper: {
                ...jestConfig.moduleNameMapper,
                // Jest 27 cannot resolve React Router 7's nested conditional export.
                '^react-router/dom$': '<rootDir>/test/react-router-dom.cjs',
                // Resolve the Markdown visitor's conditional self-reference with Node.
                '^unist-util-visit-parents/do-not-use-color$': require.resolve(
                    'unist-util-visit-parents/do-not-use-color',
                    { paths: [path.dirname(require.resolve('hast-util-raw'))] },
                ),
            },
        }),
    },

    style: {
        modules: {
            localIdentName,
        },
    },

    plugins: [
        { plugin: BabelRcPlugin },
        { plugin: CracoCSSModules },
        { plugin: CracoEnvPlugin, options: {
            envDir: './.environments',
        } },
    ],

    devServer: configureDevServer,

    webpack: {
        alias: {
            // aliases used in JS/TS
            '~': resolve('src'),
            '@earn': resolve('src/apps/earn/src'),
            '@learn': resolve('src/apps/learn/src'),
            '@devCenter': resolve('src/apps/dev-center/src'),
            '@gamificationAdmin': resolve('src/apps/gamification-admin/src'),
            '@profiles': resolve('src/apps/profiles/src'),
            '@wallet': resolve('src/apps/wallet/src'),
            '@walletAdmin': resolve('src/apps/wallet-admin/src'),
            '@engagements': resolve('src/apps/engagements/src'),

            '@platform': resolve('src/apps/platform/src'),
            // aliases used in SCSS files
            '@libs/ui/styles': resolve('src/libs/ui/lib/styles'),
        },
        configure: configureWebpack,
    }
}
