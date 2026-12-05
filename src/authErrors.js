// Supabase limits how many auth emails a project can send per hour. The built-in sender is tiny (a few per
// hour for the WHOLE project, and changing an email uses two), so people hit it quickly while testing.
export const EMAIL_LIMIT_MESSAGE =
  'Too many emails were sent recently, so sending is paused for a while. Please wait about an hour and try again. ' +
  'If this keeps happening, the administrator needs to set up a custom email service (see the README).'

export function isEmailRateLimit(error) {
  return Boolean(
    error && (error.status === 429 || error.code === 'over_email_send_rate_limit' || /rate limit/i.test(error.message ?? '')),
  )
}

/** An Error the UI can recognise (`err.rateLimited`) to start a cool-down instead of letting people retry. */
export function emailLimitError() {
  const e = new Error(EMAIL_LIMIT_MESSAGE)
  e.rateLimited = true
  return e
}
