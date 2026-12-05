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

// Reserved placeholder domains (example.com, *.test, ...): they cannot receive mail, and Supabase refuses to send to them.
// Keep in step with is_placeholder_email() in supabase/schema.sql.
const PLACEHOLDER = /^(example\.(com|net|org)|localhost|.+\.(test|example|invalid|localhost))$/
export const isPlaceholderEmail = (email) => PLACEHOLDER.test(String(email ?? '').trim().split('@')[1]?.toLowerCase() ?? '')

/** Supabase's own "Email address "x" is invalid" (error code email_address_invalid). */
export const isInvalidEmailError = (error) =>
  Boolean(error && (error.code === 'email_address_invalid' || /^Email address ".*" is invalid/i.test(error.message ?? '')))

export const PLACEHOLDER_EMAIL_MESSAGE =
  'Supabase will not send email to placeholder addresses such as example.com, so this change cannot be confirmed. Use a real email address.'
