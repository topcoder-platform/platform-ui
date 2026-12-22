/* eslint-disable ordered-imports/ordered-imports */
// Import each app's routes module directly (not the app barrel) so app
// libraries stay in their lazily loaded chunks instead of the main bundle.
import { lazyLoad, LazyLoadedComponent, PlatformRoute } from '~/libs/core'
import { learnRoutes } from '~/apps/learn/src/learn.routes'
import { devCenterRoutes } from '~/apps/dev-center/src/dev-center.routes'
import { campusRoutes } from '~/apps/campus/src/campus.routes'
import { profilesRoutes } from '~/apps/profiles/src/profiles.routes'
import { accountsRoutes } from '~/apps/accounts/src/accounts.routes'
import { onboardingRoutes } from '~/apps/onboarding/src/onboarding.routes'
import { walletRoutes } from '~/apps/wallet/src/wallet.routes'
import { walletAdminRoutes } from '~/apps/wallet-admin/src/wallet-admin.routes'
import { copilotsRoutes } from '~/apps/copilots/src/copilots.routes'
import { adminRoutes } from '~/apps/admin/src/admin-app.routes'
import { reportsRoutes } from '~/apps/reports/src/reports-app.routes'
import { salesRoutes } from '~/apps/sales/src/sales.routes'
import { reviewRoutes } from '~/apps/review/src/review-app.routes'
import { workRoutes } from '~/apps/work/src/work-app.routes'
import { calendarRoutes } from '~/apps/calendar/src/calendar-app.routes'
import { engagementsRoutes } from '~/apps/engagements/src/engagements.routes'
import { customerPortalRoutes } from '~/apps/customer-portal/src/customer-portal.routes'
import { procurementRoutes } from '~/apps/procurement/src/procurement-app.routes'
import { statusRoutes } from '~/apps/status/src/status-app.routes'
import { supportRoutes } from '~/apps/support/src/support-app.routes'
import { thriveRoutes } from '~/apps/thrive/src/thrive.routes'
import { timelineWallRoutes } from '~/apps/timeline-wall/src/timeline-wall.routes'
import { forumsRoutes } from '~/apps/forums/src/forums.routes'
import {
    legacyOpportunityRoutes,
    opportunitiesRoutes,
    topgearRoutes,
} from '~/apps/opportunities/src/opportunities.routes'
import { analyticsRoutes } from '~/apps/analytics/src/analytics-app.routes'
import { contactRoutes } from '~/apps/contact/src/contact-app.routes'
import { statisticsRoutes } from '~/apps/statistics/src/statistics.routes'
import { gigsRoutes } from '~/apps/gigs/src/gigs.routes'

const Home: LazyLoadedComponent = lazyLoad(
    () => import('./routes/home'),
    'HomePage',
)

const NotFound: LazyLoadedComponent = lazyLoad(
    () => import('./routes/not-found'),
    'NotFoundPage',
)

const homeRoutes: ReadonlyArray<PlatformRoute> = [
    {
        element: <Home />,
        id: 'Home page',
        route: '',
    },
]

// Catch-all for paths Platform UI is served for but does not own a route for,
// eg. `/opportunities` on the Topcoder apex host. React-router ranks the `*`
// path last, so this never shadows a route declared above.
const notFoundRoutes: ReadonlyArray<PlatformRoute> = [
    {
        element: <NotFound />,
        id: 'Not found page',
        route: '*',
    },
]

export const platformRoutes: Array<PlatformRoute> = [
    // NOTE: Order matters here bc the active tool
    // is determined by finding the first route
    // that matches the current path
    ...onboardingRoutes,
    ...topgearRoutes,
    ...legacyOpportunityRoutes,
    ...opportunitiesRoutes,
    ...forumsRoutes,
    ...timelineWallRoutes,
    ...gigsRoutes,
    ...statisticsRoutes,
    ...devCenterRoutes,
    ...campusRoutes,
    ...copilotsRoutes,
    ...learnRoutes,
    ...profilesRoutes,
    ...walletRoutes,
    ...walletAdminRoutes,
    ...accountsRoutes,
    ...reviewRoutes,
    ...workRoutes,
    ...calendarRoutes,
    ...engagementsRoutes,
    ...procurementRoutes,
    ...analyticsRoutes,
    ...contactRoutes,
    ...statusRoutes,
    ...supportRoutes,
    ...thriveRoutes,
    ...homeRoutes,
    ...adminRoutes,
    ...reportsRoutes,
    ...salesRoutes,
    ...customerPortalRoutes,
    ...notFoundRoutes,
]
