export type FeedbackReport = {
  product: 'catalog' | 'world' | 'guest' | 'staff' | 'underway'
  message: string
  requestId: string
  context: Record<string, string>
}
export type Receipt = { id: string; token: string }

async function post(base: string, path: string, body: FeedbackReport | Receipt) {
  if (!/^https:\/\/[^/?#@]+$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) throw new Error('Invalid feedback endpoint')
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 12000)
  try {
    const response = await fetch(base + path, {
      method: 'POST', credentials: 'omit', redirect: 'error', signal: controller.signal,
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    if (!response.ok) throw new Error('Feedback unavailable')
    return await response.json()
  } finally {
    clearTimeout(timeout)
  }
}

export async function submitFeedback(base: string, report: FeedbackReport): Promise<Receipt> {
  const data = await post(base, '/v1/reports', report)
  if (typeof data?.id !== 'string' || !data.id || typeof data.token !== 'string' || !data.token) throw new Error('Invalid receipt')
  return { id: data.id, token: data.token }
}

export async function feedbackStatus(base: string, receipt: Receipt): Promise<'pending' | 'released'> {
  const data = await post(base, '/v1/status', receipt)
  if (data?.status !== 'pending' && data?.status !== 'released') throw new Error('Invalid status')
  return data.status
}
