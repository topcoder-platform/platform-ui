/* eslint-disable react/jsx-no-bind */

import {
    ChangeEvent,
    FC,
    useCallback,
    useEffect,
    useState,
} from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import { PageWrapper } from '~/apps/review/src/lib/components/PageWrapper'
import { Button, IconOutline, Tooltip } from '~/libs/ui'

import {
    rootRoute,
} from '../../../config/routes.config'
import {
    EngagementLead,
    EngagementLeadStatusInitiator,
    EngagementLeadStatusUpdate,
    EngagementLeadType,
} from '../../../lib/models/EngagementLead.model'
import {
    fetchEngagementLeadById,
    updateEngagementLeadStatus,
} from '../../../lib/services/engagement-leads.service'
import {
    ErrorMessage,
    LoadingSpinner,
} from '../../../lib/components'
import { EngagementLeadNotesModal } from '../../../lib/components/EngagementLeadNotesModal'
import { FlexiTalentCalculatorModal } from '../../../lib/components/FlexiTalentCalculatorModal'
import {
    LeadStatusReasonKind,
    LeadStatusReasonModal,
    LEAD_STATUS_INITIATOR_OPTIONS,
} from '../../../lib/components/LeadStatusReasonModal'
import {
    extractErrorMessage,
    showErrorToast,
    showSuccessToast,
} from '../../../lib/utils'
import { fetchEngagement } from '../../../lib/services/engagements.service'
import {
    canCreateEngagementFromLead,
    getEngagementLeadsTabPath,
    getLeadDisplayStatus,
    getLeadStatusUpdateValue,
    LEAD_STATUS_UPDATE_OPTIONS,
} from '../../../lib/utils/engagement-leads.utils'
import {
    openResolvedUrlInNewTab,
    withQueryParams,
} from '../../../lib/utils/navigation.utils'

import styles from './EngagementLeadDetailPage.module.scss'

function formatLabel(value: string): string {
    return value
        .toLowerCase()
        .replace(/_/g, ' ')
}

function formatDate(value: string): string {
    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
        return value
    }

    return date.toLocaleString()
}

function formatBoolean(value: boolean): string {
    return value ? 'Yes' : 'No'
}

interface DetailFieldProps {
    label: string
    value?: string | number | null
    fullWidth?: boolean
}

const DetailField: FC<DetailFieldProps> = props => (
    <div className={`${styles.field} ${props.fullWidth ? styles.fullWidth : ''}`}>
        <span className={styles.fieldLabel}>{props.label}</span>
        <span className={styles.fieldValue}>{props.value ?? '—'}</span>
    </div>
)

export const EngagementLeadDetailPage: FC = () => {
    const params = useParams<{ leadId: string }>()
    const leadId = params.leadId || ''
    const navigate = useNavigate()

    const [lead, setLead] = useState<EngagementLead | undefined>(undefined)
    const [loading, setLoading] = useState<boolean>(true)
    const [error, setError] = useState<string | undefined>(undefined)
    const [updatingStatus, setUpdatingStatus] = useState<boolean>(false)
    const [projectId, setProjectId] = useState<string>('')
    const [viewingEngagement, setViewingEngagement] = useState<boolean>(false)
    // Set while the On Hold or Lost modal asks for who initiated it and why.
    const [reasonKind, setReasonKind] = useState<LeadStatusReasonKind | undefined>(undefined)
    const [notesOpen, setNotesOpen] = useState<boolean>(false)
    const [calculatorOpen, setCalculatorOpen] = useState<boolean>(false)

    const leadsBackUrl = `${rootRoute}${getEngagementLeadsTabPath(lead?.leadType)}`
    // Each lead shows only what its intake form asks for. The Wipro Direct form has no role,
    // experience, or commercial fields, so those stay off its view.
    const isWiproConsumption = lead?.leadType !== EngagementLeadType.WIPRO_DIRECT
    // Consumption leads submitted before the form switched to a maximum cost still carry
    // an engagement model and bill rate, so those show only when present.
    const legacyBillRate = lead?.billRateCurrency && lead.billRateAmount
        ? `${lead.billRateCurrency} ${lead.billRateAmount}/hour`
        : undefined

    const loadLead = useCallback(async (): Promise<void> => {
        if (!leadId) {
            setError('Engagement lead not found.')
            setLoading(false)
            return
        }

        setLoading(true)
        setError(undefined)

        try {
            const response = await fetchEngagementLeadById(leadId)
            setLead(response)
        } catch (err: unknown) {
            setError(extractErrorMessage(err, 'Unable to load engagement lead.'))
        } finally {
            setLoading(false)
        }
    }, [leadId])

    useEffect(() => {
        loadLead()
            .catch(() => undefined)
    }, [loadLead])

    const handleStatusUpdate = useCallback(async (
        status: EngagementLeadStatusUpdate,
        reason?: string,
        initiatedBy?: EngagementLeadStatusInitiator,
    ): Promise<void> => {
        if (!leadId || updatingStatus) {
            return
        }

        setUpdatingStatus(true)

        try {
            const updated = await updateEngagementLeadStatus(leadId, status, reason, initiatedBy)
            setLead(updated)
            setReasonKind(undefined)
            showSuccessToast('Lead status updated.')
        } catch (err: unknown) {
            showErrorToast(extractErrorMessage(err, 'Unable to update lead status.'))
        } finally {
            setUpdatingStatus(false)
        }
    }, [leadId, updatingStatus])

    const handleCreateEngagement = useCallback(() => {
        const normalizedProjectId = projectId.trim()

        if (!normalizedProjectId) {
            showErrorToast('Please enter a project ID to create an engagement.')
            return
        }

        const createUrl = withQueryParams(
            `${rootRoute}/projects/${encodeURIComponent(normalizedProjectId)}/engagements/new`,
            { leadId },
        )

        navigate(createUrl)
    }, [leadId, navigate, projectId])

    const handleViewEngagement = useCallback(async (): Promise<void> => {
        const engagementId = lead?.convertedEngagementId

        if (!engagementId || viewingEngagement) {
            return
        }

        setViewingEngagement(true)

        try {
            await openResolvedUrlInNewTab(async () => {
                const engagement = await fetchEngagement(engagementId)
                const engagementProjectId = String(engagement.projectId || engagement.project?.id || '')
                    .trim()

                if (!engagementProjectId) {
                    throw new Error('Unable to locate the project for this engagement.')
                }

                return `${rootRoute}/projects/${engagementProjectId}/engagements/${engagementId}/view`
            })
        } catch (err: unknown) {
            showErrorToast(extractErrorMessage(err, 'Unable to open engagement.'))
        } finally {
            setViewingEngagement(false)
        }
    }, [lead?.convertedEngagementId, viewingEngagement])

    const currentStatusValue = lead ? getLeadStatusUpdateValue(String(lead.status)) : undefined

    // Picking a status saves it straight away, except On Hold and Lost, which first ask who initiated
    // it and why. The dropdown follows the saved lead, so it stays on the current status until the
    // update lands.
    function handleStatusSelect(event: ChangeEvent<HTMLSelectElement>): void {
        const status = event.target.value as EngagementLeadStatusUpdate

        if (status === currentStatusValue) {
            return
        }

        if (status === EngagementLeadStatusUpdate.LOST || status === EngagementLeadStatusUpdate.ON_HOLD) {
            setReasonKind(status === EngagementLeadStatusUpdate.LOST ? 'LOST' : 'ON_HOLD')
            return
        }

        handleStatusUpdate(status)
            .catch(() => undefined)
    }

    const canCreateEngagement = lead && canCreateEngagementFromLead(lead)
    // Only a lead that is on hold or lost has an initiator; older ones may have none.
    const statusInitiatedByLabel = (
        currentStatusValue === EngagementLeadStatusUpdate.LOST
        || currentStatusValue === EngagementLeadStatusUpdate.ON_HOLD
    )
        ? LEAD_STATUS_INITIATOR_OPTIONS.find(option => option.value === lead?.statusInitiatedBy)?.label
        : undefined

    return (
        <PageWrapper
            backUrl={leadsBackUrl}
            breadCrumb={[]}
            pageTitle={lead?.roleTitle || 'Engagement Lead'}
        >
            <div className={styles.container}>
                {loading && <LoadingSpinner />}

                {error && (
                    <ErrorMessage
                        message={error}
                        onRetry={() => {
                            loadLead()
                                .catch(() => undefined)
                        }}
                    />
                )}

                {!loading && !error && lead && (
                    <>
                        <div className={styles.actions}>
                            <span className={styles.statusPill}>
                                {getLeadDisplayStatus(String(lead.status))}
                            </span>

                            <label className={styles.statusSelectField} htmlFor='lead-status'>
                                <span>Status</span>
                                <select
                                    className={styles.statusSelect}
                                    disabled={updatingStatus}
                                    id='lead-status'
                                    onChange={handleStatusSelect}
                                    value={currentStatusValue}
                                >
                                    {LEAD_STATUS_UPDATE_OPTIONS.map(option => (
                                        <option key={option.value} value={option.value}>
                                            {option.label}
                                        </option>
                                    ))}
                                </select>
                            </label>

                            {/* Same Notes and Cost Calculator as the leads list. The trigger is blurred
                                so the tooltip does not reopen when the modal hands focus back. */}
                            <div className={styles.iconActions}>
                                <Tooltip content='Notes' triggerOn='click-hover'>
                                    <button
                                        aria-label='Notes'
                                        className={`${styles.iconButton} ${
                                            lead.notes?.length ? styles.iconButtonActive : ''
                                        }`}
                                        type='button'
                                        onClick={event => {
                                            event.currentTarget.blur()
                                            setNotesOpen(true)
                                        }}
                                    >
                                        <IconOutline.DocumentAddIcon aria-hidden className={styles.icon} />
                                    </button>
                                </Tooltip>
                                <Tooltip content='Cost Calculator' triggerOn='click-hover'>
                                    <button
                                        aria-label='Cost Calculator'
                                        className={styles.iconButton}
                                        type='button'
                                        onClick={event => {
                                            event.currentTarget.blur()
                                            setCalculatorOpen(true)
                                        }}
                                    >
                                        <IconOutline.CalculatorIcon aria-hidden className={styles.icon} />
                                    </button>
                                </Tooltip>
                            </div>
                        </div>

                        {lead.convertedEngagementId && (
                            <Button
                                disabled={viewingEngagement}
                                primary
                                onClick={() => {
                                    handleViewEngagement()
                                        .catch(() => undefined)
                                }}
                            >
                                View Engagement
                            </Button>
                        )}

                        {canCreateEngagement && (
                            <div className={styles.createEngagementRow}>
                                <input
                                    className={styles.projectInput}
                                    placeholder='Enter project ID to create engagement'
                                    value={projectId}
                                    onChange={event => setProjectId(event.target.value)}
                                />
                                <Button primary onClick={handleCreateEngagement}>
                                    Create Engagement from Lead
                                </Button>
                            </div>
                        )}

                        {lead.convertedEngagementId && (
                            <DetailField
                                fullWidth
                                label='Converted Engagement ID'
                                value={lead.convertedEngagementId}
                            />
                        )}

                        {currentStatusValue === EngagementLeadStatusUpdate.LOST && lead.rejectionReason && (
                            <DetailField
                                fullWidth
                                label='Lost Reason'
                                value={lead.rejectionReason}
                            />
                        )}

                        {currentStatusValue === EngagementLeadStatusUpdate.ON_HOLD && lead.onHoldReason && (
                            <DetailField
                                fullWidth
                                label='On Hold Reason'
                                value={lead.onHoldReason}
                            />
                        )}

                        {statusInitiatedByLabel && (
                            <DetailField
                                fullWidth
                                label='Initiated By'
                                value={statusInitiatedByLabel}
                            />
                        )}

                        <section className={styles.section}>
                            <h3 className={styles.sectionTitle}>Contact & Account</h3>
                            <div className={styles.grid}>
                                <DetailField label='Work Email (SPOC)' value={lead.workEmail} />
                                <DetailField label='Account / Customer' value={lead.accountName} />
                                <DetailField label='SMU' value={lead.smu} />
                                <DetailField label='Submitted' value={formatDate(lead.createdAt)} />
                            </div>
                        </section>

                        <section className={styles.section}>
                            <h3 className={styles.sectionTitle}>Role Requirements</h3>
                            <div className={styles.grid}>
                                {isWiproConsumption && (
                                    <>
                                        {lead.engagementModel && (
                                            <DetailField
                                                label='Engagement Model'
                                                value={formatLabel(String(lead.engagementModel))}
                                            />
                                        )}
                                        <DetailField label='Role Title' value={lead.roleTitle} />
                                    </>
                                )}
                                <DetailField
                                    fullWidth
                                    label='Job Description'
                                    value={lead.jobDescription}
                                />
                                <DetailField
                                    fullWidth
                                    label='Required Skills'
                                    value={lead.requiredSkills.join(', ')}
                                />
                                {isWiproConsumption && (
                                    <DetailField label='Min Years Experience' value={lead.minYearsExperience} />
                                )}
                            </div>
                        </section>

                        <section className={styles.section}>
                            <h3 className={styles.sectionTitle}>Engagement Details</h3>
                            <div className={styles.grid}>
                                <DetailField label='Resources Required' value={lead.resourcesRequired} />
                                <DetailField
                                    label='Preferred Start Date'
                                    value={lead.preferredStartDate ? formatDate(lead.preferredStartDate) : undefined}
                                />
                                <DetailField label='Duration' value={lead.engagementDuration} />
                                <DetailField label='Working Hours / Day' value={lead.workingHoursPerDay} />
                                <DetailField label='Time Zone' value={lead.timeZoneRequirement} />
                                <DetailField label='Location Restrictions' value={lead.workLocationRestrictions} />
                                <DetailField label='Remote Accepted' value={formatBoolean(lead.remoteWorkAccepted)} />
                            </div>
                        </section>

                        {isWiproConsumption && (
                            <section className={styles.section}>
                                <h3 className={styles.sectionTitle}>Commercials</h3>
                                <div className={styles.grid}>
                                    <DetailField label='Maximum Cost' value={lead.maximumCost} />
                                    {legacyBillRate && (
                                        <DetailField label='Client Bill Rate' value={legacyBillRate} />
                                    )}
                                </div>
                            </section>
                        )}
                    </>
                )}

                {notesOpen && lead && (
                    <EngagementLeadNotesModal
                        lead={lead}
                        onClose={() => setNotesOpen(false)}
                        onSaved={updated => {
                            setLead(updated)
                            setNotesOpen(false)
                        }}
                    />
                )}

                {calculatorOpen && lead && (
                    <FlexiTalentCalculatorModal
                        lead={lead}
                        onClose={() => setCalculatorOpen(false)}
                    />
                )}

                {reasonKind && lead && (
                    <LeadStatusReasonModal
                        // A fresh modal for each status, so On Hold does not keep what was typed for Lost.
                        key={reasonKind}
                        kind={reasonKind}
                        leadId={lead.id}
                        saving={updatingStatus}
                        onCancel={() => setReasonKind(undefined)}
                        onConfirm={(reason, initiatedBy) => {
                            handleStatusUpdate(
                                reasonKind === 'LOST'
                                    ? EngagementLeadStatusUpdate.LOST
                                    : EngagementLeadStatusUpdate.ON_HOLD,
                                reason,
                                initiatedBy,
                            )
                                .catch(() => undefined)
                        }}
                    />
                )}
            </div>
        </PageWrapper>
    )
}

export default EngagementLeadDetailPage
