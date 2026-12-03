import { FC, useContext, useState } from 'react'
import { useSWRConfig } from 'swr'
import { FullConfiguration } from 'swr/dist/types'

import { Button } from '~/libs/ui'

import { ChallengeDetailContext, ReviewAppContext } from '../../contexts'
import { useRolePermissions, UseRolePermissionsResult } from '../../hooks'
import { AiReviewDecision, ChallengeDetailContextModel, ReviewAppContextModel } from '../../models'
import type { AiReviewEscalationDecision } from '../../services/aiReviewEscalation.service'
import { getAiReviewDecisionsCacheKey } from '../../services/aiReview.service'
import { refreshChallengeReviewData } from '../../utils/reviewReopen.utils'
import { EscalationModals } from '../TableReview/EscalationModals'

interface Props {
    decision: AiReviewDecision
}

export const ScreeningEscalationActions: FC<Props> = props => {
    const decision = props.decision
    const { challengeInfo, myResources, resources }: ChallengeDetailContextModel = useContext(ChallengeDetailContext)
    const { loginUserInfo }: ReviewAppContextModel = useContext(ReviewAppContext)
    const { isAdmin, hasCopilotRole }: UseRolePermissionsResult = useRolePermissions()
    const { mutate }: FullConfiguration = useSWRConfig()
    const [action, setAction] = useState<'escalate' | 'unlock' | 'verify'>()
    const canUnlock = isAdmin || hasCopilotRole
    const escalations = decision.escalations ?? []
    const isReviewer = myResources.some(resource => resource.roleName?.toLowerCase()
        .includes('reviewer'))
    const canEscalate = isReviewer && !canUnlock && !escalations.some(
        escalation => escalation.createdBy === String(loginUserInfo?.userId),
    )
    // eslint-disable-next-line unicorn/no-null -- React components return null when there are no actions.
    if (!canUnlock && !canEscalate) return null

    const submission = { id: decision.submissionId }
    const escalationDecision: AiReviewEscalationDecision = {
        aiReviewDecisionId: decision.id,
        challengeId: challengeInfo?.id,
        decisionStatus: decision.status,
        escalations,
        submissionId: decision.submissionId,
        submissionLocked: decision.submissionLocked,
    }
    const pending = escalations.filter(escalation => escalation.status === 'PENDING_APPROVAL')
    function close(): void { setAction(undefined) }
    async function refresh(): Promise<void> {
        await mutate(getAiReviewDecisionsCacheKey(decision.configId))
        if (challengeInfo?.id) await refreshChallengeReviewData(challengeInfo.id)
    }

    const verifyTarget = action === 'verify'
        ? { decision: escalationDecision, escalations: pending, submission }
        : undefined
    const handles = resources.map(resource => [resource.memberId, { handle: resource.memberHandle }] as const)

    return (
        <>
            {canEscalate && <Button secondary onClick={function escalate() { setAction('escalate') }}>Escalate</Button>}
            {canUnlock && <Button secondary onClick={function unlock() { setAction('unlock') }}>Unlock</Button>}
            {canUnlock && pending.length > 0 && (
                <Button secondary onClick={function verify() { setAction('verify') }}>Verify escalation</Button>
            )}
            {action && (
                <EscalationModals
                    escalateTarget={action === 'escalate' ? submission : undefined}
                    setEscalateTarget={close}
                    unlockTarget={action === 'unlock' ? submission : undefined}
                    setUnlockTarget={close}
                    verifyTarget={verifyTarget}
                    setVerifyTarget={close}
                    escalationDecisionBySubmissionId={new Map([[submission.id, escalationDecision]])}
                    handleByMemberId={new Map(handles)}
                    revalidateEscalationData={refresh}
                />
            )}
        </>
    )
}
