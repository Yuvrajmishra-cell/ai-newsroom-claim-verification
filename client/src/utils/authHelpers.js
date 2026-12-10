const EMAIL_COOLDOWN_STORAGE_KEY = 'ai_newsroom_auth_email_cooldown_until';

/**
 * Detects Supabase auth email rate limit errors without exposing raw internals.
 */
export const isEmailRateLimitError = (err) => {
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || '').toLowerCase();
  return (
    err?.status === 429 ||
    code === 'over_email_send_rate_limit' ||
    code === 'over_request_rate_limit' ||
    msg.includes('email rate limit') ||
    msg.includes('rate limit exceeded')
  );
};

/**
 * Persists the end timestamp (ms) of the email send cooldown across refreshes.
 */
export const persistEmailCooldown = (seconds, storage = typeof window !== 'undefined' ? window.sessionStorage : null) => {
  const numericSeconds = Number(seconds);
  if (!storage || !Number.isFinite(numericSeconds) || numericSeconds <= 0) return 0;
  const untilMs = Date.now() + numericSeconds * 1000;
  try {
    storage.setItem(EMAIL_COOLDOWN_STORAGE_KEY, String(untilMs));
  } catch {
    // Ignore storage quota / privacy-mode errors
  }
  return numericSeconds;
};

/**
 * Returns remaining whole seconds for any active email send cooldown.
 */
export const readEmailCooldownSeconds = (storage = typeof window !== 'undefined' ? window.sessionStorage : null) => {
  if (!storage) return 0;
  try {
    const raw = storage.getItem(EMAIL_COOLDOWN_STORAGE_KEY);
    const untilMs = Number(raw);
    if (!Number.isFinite(untilMs) || untilMs <= Date.now()) {
      storage.removeItem(EMAIL_COOLDOWN_STORAGE_KEY);
      return 0;
    }
    return Math.ceil((untilMs - Date.now()) / 1000);
  } catch {
    return 0;
  }
};

/**
 * Detects unconfirmed email sign-in rejections.
 */
export const isEmailNotConfirmedError = (err) => {
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || '').toLowerCase();
  return code === 'email_not_confirmed' || msg.includes('email not confirmed');
};

/**
 * Maps Supabase Auth errors into clear, actionable newsroom UI messages.
 */
export const formatSupabaseAuthError = (err) => {
  if (isEmailRateLimitError(err)) {
    return (
      'Supabase email rate limit reached (free tier allows ~2 confirmation emails per hour). ' +
      'Please wait before registering or resending another confirmation email. ' +
      'Existing confirmed users can still sign in normally.'
    );
  }

  if (isEmailNotConfirmedError(err)) {
    return (
      'Your email address has not been confirmed yet. Check your inbox for the verification link, ' +
      'or use the Resend Confirmation Email button below (once per minute).'
    );
  }

  const msg = String(err?.message || '').toLowerCase();
  if (msg.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please verify your credentials and try again.';
  }

  return err?.message || 'Authentication failed. Please try again.';
};
