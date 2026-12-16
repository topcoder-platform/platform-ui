import { FC } from 'react'

import { Button } from '~/libs/ui'

import { StickySidebar } from '../../../lib'

import styles from './EnrollmentSidebar.module.scss'

interface EnrollmentSidebarProps {
    onEnroll: () => Promise<void>
}

const EnrollmentSidebar: FC<EnrollmentSidebarProps> = (props: EnrollmentSidebarProps) => (
    <StickySidebar className={styles.wrap}>
        <div className={styles.header}>
            <div className={styles.freeLabel}>FREE</div>
            <span className='strike'>$20</span>
        </div>
        <hr />
        <div className={styles.form}>
            <div className={styles.noPaymentBanner}>
                <h3 className='details'>No payment required</h3>
                <div className='body-medium'>
                    Free for a limited time.
                </div>
            </div>
            <Button
                primary
                onClick={props.onEnroll}
                label='Complete Enrollment'
                size='xl'
            />
        </div>
    </StickySidebar>
)

export default EnrollmentSidebar
