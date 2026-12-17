import type { Skill } from './Skill.model'

/**
 * SUBMITTED shows as New. Leads go through Sourcing and then Screening, and On Hold and Lost keep
 * the stage the lead was in. QUALIFIED and CONVERTED are retired and count as Sourcing.
 */
export enum EngagementLeadStatus {
    SUBMITTED = 'SUBMITTED',
    SOURCING = 'SOURCING',
    SCREENING = 'SCREENING',
    QUALIFIED = 'QUALIFIED',
    CONVERTED = 'CONVERTED',
    FULFILLED = 'FULFILLED',
    PARTIALLY_FULFILLED = 'PARTIALLY_FULFILLED',
    ON_HOLD_SOURCING = 'ON_HOLD_SOURCING',
    ON_HOLD_SCREENING = 'ON_HOLD_SCREENING',
    LOST_SOURCING = 'LOST_SOURCING',
    LOST_SCREENING = 'LOST_SCREENING',
}

/**
 * Statuses a Talent Manager can pick on the lead page. The API saves On Hold and Lost as the On
 * Hold or Lost status of the lead's stage.
 */
export enum EngagementLeadStatusUpdate {
    NEW = 'SUBMITTED',
    SOURCING = 'SOURCING',
    SCREENING = 'SCREENING',
    FULFILLED = 'FULFILLED',
    PARTIALLY_FULFILLED = 'PARTIALLY_FULFILLED',
    ON_HOLD = 'ON_HOLD',
    LOST = 'LOST',
}

/** Who put a lead on hold or lost it. */
export enum EngagementLeadStatusInitiator {
    TOPCODER = 'TOPCODER',
    ACCOUNT = 'ACCOUNT',
}

export enum EngagementModel {
    TIME_AND_MATERIAL = 'TIME_AND_MATERIAL',
    FIXED_PRICE = 'FIXED_PRICE',
}

export enum ExperienceLevel {
    JUNIOR = 'JUNIOR',
    MID = 'MID',
    SENIOR = 'SENIOR',
    LEAD_ARCHITECT = 'LEAD_ARCHITECT',
}

export enum EngagementLeadStatusGroup {
    NEW = 'NEW',
    SOURCING = 'SOURCING',
    SCREENING = 'SCREENING',
    FULFILLED = 'FULFILLED',
    PARTIALLY_FULFILLED = 'PARTIALLY_FULFILLED',
    ON_HOLD_SOURCING = 'ON_HOLD_SOURCING',
    ON_HOLD_SCREENING = 'ON_HOLD_SCREENING',
    LOST_SOURCING = 'LOST_SOURCING',
    LOST_SCREENING = 'LOST_SCREENING',
}

export enum EngagementLeadType {
    WIPRO_CONSUMPTION = 'WIPRO_CONSUMPTION',
    WIPRO_DIRECT = 'WIPRO_DIRECT',
}

export enum LeadPriority {
    CRITICAL = 'CRITICAL',
    HIGH = 'HIGH',
    MEDIUM = 'MEDIUM',
    LOW = 'LOW',
}

export interface EngagementLeadNote {
    id: string
    content: string
    createdAt: string
    createdBy?: string | null
}

export interface EngagementLead {
    id: string
    leadType: EngagementLeadType | string
    workEmail: string
    accountName: string
    smu: string
    engagementModel?: EngagementModel | string | null
    roleTitle?: string | null
    jobDescription: string
    requiredSkills: string[]
    experienceLevel?: ExperienceLevel | string | null
    minYearsExperience?: number | null
    industryDomain?: string | null
    resourcesRequired: number
    preferredStartDate?: string | null
    engagementDuration: string
    workingHoursPerDay: number
    timeZoneRequirement: string
    remoteWorkAccepted: boolean
    workLocationRestrictions?: string | null
    billRateCurrency?: string | null
    billRateAmount?: string | null
    maximumCost?: string | null
    priority?: LeadPriority | string | null
    additionalRequirements?: string | null
    /** Oldest first. */
    notes?: EngagementLeadNote[]
    status: EngagementLeadStatus | string
    /** Why the lead was lost; set only while it is lost. */
    rejectionReason?: string | null
    /** Why the lead was put on hold; set only while it is on hold. */
    onHoldReason?: string | null
    /**
     * Who put the lead on hold or lost it; set only while it is on hold or lost. Leads put on hold or
     * lost before this was recorded have none.
     */
    statusInitiatedBy?: EngagementLeadStatusInitiator | string | null
    convertedEngagementId?: string | null
    createdAt: string
    updatedAt: string
}

export interface EngagementLeadPrefill {
    account: string
    smu: string
    spoc: string
    title: string
    description: string
    requiredSkillNames: string[]
    // Standardized skills matched to `requiredSkillNames`; older API versions leave both unset.
    requiredSkills?: Skill[]
    unresolvedSkillNames?: string[]
    roleLevel?: string | null
    requiredMemberCount?: number | null
    durationStartDate?: string | null
    durationMonths?: number | null
    compensationRange?: string | null
    timeZones: string[]
    countries: string[]
    receivedDateFromAccount?: string | null
    additionalRequirements?: string | null
}

export interface EngagementLeadFilters {
    accountName?: string
    engagementModel?: EngagementModel | string
    experienceLevel?: ExperienceLevel | string
    leadType?: EngagementLeadType | string
    page?: number
    perPage?: number
    priority?: LeadPriority | string
    roleTitle?: string
    smu?: string
    sortBy?: 'createdAt' | 'preferredStartDate' | 'priority'
    sortOrder?: 'asc' | 'desc'
    status?: EngagementLeadStatus | string
    /** Several groups are ORed. */
    statusGroup?: EngagementLeadStatusGroup | string | Array<EngagementLeadStatusGroup | string>
}

export interface EngagementLeadListResponse {
    data: EngagementLead[]
    meta: {
        page: number
        perPage: number
        totalCount: number
        totalPages: number
    }
}
