import { FC, ReactNode } from 'react'

import { IconOutline } from '~/libs/ui'

import { rootRoute } from '../../../config/routes.config'
import { ENGAGEMENTS_APP_URL } from '../../constants'

import styles from './TimesheetEngagementLink.module.scss'

/**
 * Entry statuses the Engagements Portal timesheet can open filtered on, read from its `status` query
 * param. Without one it opens on the entries pending approval.
 */
export type TimesheetLinkStatus = 'APPROVED' | 'SUBMITTED'

/**
 * Timesheet page for an engagement and assignee, in the Engagements Portal. The portal checks the
 * caller's access itself, so linking here grants nothing.
 */
export function buildEngagementTimesheetUrl(
    engagementId: number | string,
    assignmentId: number | string,
    status?: TimesheetLinkStatus,
): string {
    const url = `${ENGAGEMENTS_APP_URL}/${encodeURIComponent(String(engagementId))}`
        + `/timesheets/${encodeURIComponent(String(assignmentId))}`

    return status ? `${url}?status=${status}` : url
}

/** The engagement's view page in the Work app. */
export function buildEngagementViewUrl(projectId: number | string, engagementId: number | string): string {
    return `${rootRoute}/projects/${encodeURIComponent(String(projectId))}`
        + `/engagements/${encodeURIComponent(String(engagementId))}/view`
}

interface NewTabLinkProps {
    children: ReactNode
    external?: boolean
    href: string
}

/** Opens in a new tab, so the list and its filters stay where they were. */
const NewTabLink: FC<NewTabLinkProps> = (props: NewTabLinkProps) => (
    <a
        className={styles.link}
        href={props.href}
        rel='noreferrer noopener'
        target='_blank'
    >
        {props.children}
        {props.external && (
            <IconOutline.ExternalLinkIcon
                aria-hidden='true'
                className={styles.externalIcon}
            />
        )}
    </a>
)

interface TimesheetEngagementLinkProps {
    engagementId?: number | string
    engagementTitle?: string
    projectId?: number | string
}

/**
 * The engagement name on the timesheet tabs, linked to the engagement's view page in the Work app.
 * Plain text when the row cannot identify the engagement.
 */
export const TimesheetEngagementLink: FC<TimesheetEngagementLinkProps> = (
    props: TimesheetEngagementLinkProps,
) => {
    const title = String(props.engagementTitle || '')
        .trim() || '-'

    if (!props.engagementId || !props.projectId) {
        return <>{title}</>
    }

    return (
        <NewTabLink href={buildEngagementViewUrl(props.projectId, props.engagementId)}>
            {title}
        </NewTabLink>
    )
}

interface TimesheetWorkPeriodLinkProps {
    assignmentId?: number | string
    engagementId?: number | string
    /** Status filter the timesheet opens on, e.g. APPROVED from the Approved Timesheets tab. */
    status?: TimesheetLinkStatus
    /** The work period as shown in the row. */
    workPeriod: string
}

/**
 * The work period on the timesheet tabs, linked to the assignee's timesheet in the Engagements Portal.
 * Plain text when the row cannot identify the timesheet.
 */
export const TimesheetWorkPeriodLink: FC<TimesheetWorkPeriodLinkProps> = (
    props: TimesheetWorkPeriodLinkProps,
) => {
    if (!props.engagementId || !props.assignmentId) {
        return <>{props.workPeriod}</>
    }

    return (
        <NewTabLink
            external
            href={buildEngagementTimesheetUrl(props.engagementId, props.assignmentId, props.status)}
        >
            {props.workPeriod}
        </NewTabLink>
    )
}

export default TimesheetEngagementLink
