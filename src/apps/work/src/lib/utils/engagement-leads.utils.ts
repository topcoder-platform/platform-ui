import {
    EngagementLead,
    EngagementLeadStatus,
    EngagementLeadStatusUpdate,
    EngagementLeadType,
} from '../models/EngagementLead.model'

export type LeadDisplayStatus =
    | 'New'
    | 'Sourcing'
    | 'Screening'
    | 'Fulfilled'
    | 'Partially Fulfilled'
    | 'On Hold Sourcing'
    | 'On Hold Screening'
    | 'Lost Sourcing'
    | 'Lost Screening'

export function formatLeadLabel(value: string): string {
    return value
        .toLowerCase()
        .replace(/_/g, ' ')
}

const LEAD_DISPLAY_STATUSES: Record<string, LeadDisplayStatus> = {
    [EngagementLeadStatus.SOURCING]: 'Sourcing',
    // Leads qualified or converted before those statuses were retired count as in Sourcing.
    [EngagementLeadStatus.QUALIFIED]: 'Sourcing',
    [EngagementLeadStatus.CONVERTED]: 'Sourcing',
    [EngagementLeadStatus.SCREENING]: 'Screening',
    [EngagementLeadStatus.FULFILLED]: 'Fulfilled',
    [EngagementLeadStatus.PARTIALLY_FULFILLED]: 'Partially Fulfilled',
    [EngagementLeadStatus.ON_HOLD_SOURCING]: 'On Hold Sourcing',
    [EngagementLeadStatus.ON_HOLD_SCREENING]: 'On Hold Screening',
    [EngagementLeadStatus.LOST_SOURCING]: 'Lost Sourcing',
    [EngagementLeadStatus.LOST_SCREENING]: 'Lost Screening',
}

export function getLeadDisplayStatus(status: string): LeadDisplayStatus {
    return LEAD_DISPLAY_STATUSES[status] ?? 'New'
}

export interface LeadStatusUpdateOption {
    label: string
    value: EngagementLeadStatusUpdate
}

/**
 * The statuses of the Status dropdown on the lead page, in the order they are listed. The stage of
 * On Hold and Lost is not picked here: the API takes it from the lead.
 */
export const LEAD_STATUS_UPDATE_OPTIONS: LeadStatusUpdateOption[] = [
    { label: 'New', value: EngagementLeadStatusUpdate.NEW },
    { label: 'Sourcing', value: EngagementLeadStatusUpdate.SOURCING },
    { label: 'Screening', value: EngagementLeadStatusUpdate.SCREENING },
    { label: 'Fulfilled', value: EngagementLeadStatusUpdate.FULFILLED },
    { label: 'Partially Fulfilled', value: EngagementLeadStatusUpdate.PARTIALLY_FULFILLED },
    { label: 'On Hold', value: EngagementLeadStatusUpdate.ON_HOLD },
    { label: 'Lost', value: EngagementLeadStatusUpdate.LOST },
]

const LEAD_STATUS_UPDATE_VALUES: Record<LeadDisplayStatus, EngagementLeadStatusUpdate> = {
    Fulfilled: EngagementLeadStatusUpdate.FULFILLED,
    'Lost Screening': EngagementLeadStatusUpdate.LOST,
    'Lost Sourcing': EngagementLeadStatusUpdate.LOST,
    New: EngagementLeadStatusUpdate.NEW,
    'On Hold Screening': EngagementLeadStatusUpdate.ON_HOLD,
    'On Hold Sourcing': EngagementLeadStatusUpdate.ON_HOLD,
    'Partially Fulfilled': EngagementLeadStatusUpdate.PARTIALLY_FULFILLED,
    Screening: EngagementLeadStatusUpdate.SCREENING,
    Sourcing: EngagementLeadStatusUpdate.SOURCING,
}

/**
 * The Status dropdown option a lead is in: both On Hold statuses are On Hold, and both Lost
 * statuses are Lost.
 * @param status Current lead status.
 */
export function getLeadStatusUpdateValue(status: string): EngagementLeadStatusUpdate {
    return LEAD_STATUS_UPDATE_VALUES[getLeadDisplayStatus(status)]
}

export function getLeadDisplayStatusClassName(
    status: string,
    styles: Record<string, string>,
): string {
    const updateValue = getLeadStatusUpdateValue(status)

    switch (updateValue) {
        case EngagementLeadStatusUpdate.SOURCING:
            return styles.statusSourcing
        case EngagementLeadStatusUpdate.SCREENING:
            return styles.statusScreening
        case EngagementLeadStatusUpdate.FULFILLED:
            return styles.statusFulfilled
        case EngagementLeadStatusUpdate.PARTIALLY_FULFILLED:
            return styles.statusPartiallyFulfilled
        case EngagementLeadStatusUpdate.ON_HOLD:
            return styles.statusOnHold
        case EngagementLeadStatusUpdate.LOST:
            return styles.statusLost
        default:
            return styles.statusNew
    }
}

export function formatLeadDate(value: string): string {
    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
        return value
    }

    return date.toLocaleDateString()
}

export function formatLeadDateTime(value: string): string {
    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
        return value
    }

    return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

export function formatLeadAge(value: string): string {
    const created = new Date(value)

    if (Number.isNaN(created.getTime())) {
        return value
    }

    const diffMs = Date.now() - created.getTime()
    const days = Math.floor(diffMs / (1000 * 60 * 60 * 24))

    if (days <= 0) {
        return 'Today'
    }

    if (days === 1) {
        return '1 day'
    }

    return `${days} days`
}

// Only new leads and leads in Sourcing or Screening can still become an engagement; each lead gets
// at most one.
export function canCreateEngagementFromLead(lead: Pick<EngagementLead, 'convertedEngagementId' | 'status'>): boolean {
    const displayStatus = getLeadDisplayStatus(String(lead.status))

    return !lead.convertedEngagementId
        && (displayStatus === 'New' || displayStatus === 'Sourcing' || displayStatus === 'Screening')
}

export function getLeadIntakeUrl(engagementsAppUrl: string): string {
    return `${engagementsAppUrl}/intake`
}

export function formatLeadType(leadType?: string | null): string {
    if (leadType === EngagementLeadType.WIPRO_DIRECT) {
        return 'Wipro Direct'
    }

    return 'Wipro Consumption'
}

export function getEngagementLeadsListUrl(rootRoutePath: string, engagementLeadsRoute: string): string {
    return `${rootRoutePath}/${engagementLeadsRoute}`
}

// Leads are a tab of the Engagements page (`?tab=leads`), so the lead type tab needs its own param.
export const ENGAGEMENTS_LEADS_TAB = 'leads'
export const LEAD_TYPE_QUERY_PARAM = 'leadType'

const WIPRO_DIRECT_QUERY_VALUE = 'wipro-direct'

export function getLeadTypeQueryValue(leadType?: string | null): string {
    return leadType === EngagementLeadType.WIPRO_DIRECT ? WIPRO_DIRECT_QUERY_VALUE : 'wipro-consumption'
}

export function getLeadTypeFromQueryValue(value?: string | null): EngagementLeadType {
    return value === WIPRO_DIRECT_QUERY_VALUE
        ? EngagementLeadType.WIPRO_DIRECT
        : EngagementLeadType.WIPRO_CONSUMPTION
}

/**
 * Path of the Leads tab on the Engagements page, relative to the Work app root.
 * @param leadType Lead type whose tab should open; defaults to Wipro Consumption.
 * @returns `/engagements?tab=leads&leadType=...`.
 */
export function getEngagementLeadsTabPath(leadType?: string | null): string {
    const params = new URLSearchParams()
    params.set('tab', ENGAGEMENTS_LEADS_TAB)
    params.set(LEAD_TYPE_QUERY_PARAM, getLeadTypeQueryValue(leadType))

    return `/engagements?${params.toString()}`
}
