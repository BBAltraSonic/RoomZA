import { processNotificationDigest } from '@/features/notifications/jobs'
import { apiFailure, apiSuccess, getRequestId } from '@/lib/api'
import { isAuthorizedCronRequest } from '@/lib/cron-auth'

export async function POST(request: Request) {
    const requestId = getRequestId(request)
    if (!isAuthorizedCronRequest(request)) {
        return apiFailure({ code: 'unauthorized', message: 'Unauthorized' }, 401, { requestId })
    }

    const result = await processNotificationDigest(requestId)
    if (!result.success) {
        return apiFailure({ code: result.code, message: result.message }, result.httpStatus, { requestId })
    }

    return apiSuccess({ success: true, message: result.message, processed: result.processed }, { requestId })
}
