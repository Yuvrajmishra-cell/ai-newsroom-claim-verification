import { createClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';
import { getSupabaseAdminClient } from '../config/supabase.js';
import { AppError } from '../utils/appError.js';

/**
 * Default JWT verifier:
 * 1. Verifies the Bearer JWT via Supabase Auth (`auth.getUser(token)`).
 * 2. Resolves the user's authoritative profile under their own RLS-scoped JWT
 *    (using the publishable key + Bearer token when configured, avoiding
 *    privileged secret-key usage for ordinary user-level lookups).
 * Never trusts frontend role headers or request body role fields.
 */
const defaultTokenVerifier = async (token) => {
  const adminClient = getSupabaseAdminClient();
  if (!adminClient) {
    throw new AppError({
      statusCode: 503,
      code: 'AUTH_SERVICE_NOT_CONFIGURED',
      message:
        'Supabase authentication requires SUPABASE_URL and SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) in server/.env.',
    });
  }

  const { data: userData, error: authError } = await adminClient.auth.getUser(token);
  if (authError || !userData?.user) {
    throw new AppError({
      statusCode: 401,
      code: 'INVALID_TOKEN',
      message: 'Authentication token is invalid or expired.',
    });
  }

  // Prefer user-scoped RLS client for reading the user's own profile
  const profileClient = env.supabasePublishableKey
    ? createClient(env.supabaseUrl, env.supabasePublishableKey, {
        auth: { autoRefreshToken: false, persistSession: false },
        global: { headers: { Authorization: `Bearer ${token}` } },
      })
    : adminClient;

  const { data: profile, error: profileError } = await profileClient
    .from('profiles')
    .select('id, full_name, email, role')
    .eq('id', userData.user.id)
    .single();

  if (profileError || !profile) {
    throw new AppError({
      statusCode: 403,
      code: 'PROFILE_NOT_FOUND',
      message: 'No editorial profile is provisioned for this authenticated account.',
    });
  }

  return profile;
};

/**
 * Factory creating authentication + RBAC middleware.
 * Accepts an optional verifier for isolated automated tests.
 */
export const createAuthMiddleware = (verifyToken = defaultTokenVerifier) => {
  const authenticate = async (req, _res, next) => {
    try {
      const authHeader = req.headers.authorization || '';
      if (!authHeader.startsWith('Bearer ')) {
        throw new AppError({
          statusCode: 401,
          code: 'UNAUTHORIZED',
          message: 'Missing Bearer authentication token.',
        });
      }

      const token = authHeader.slice(7).trim();
      if (!token) {
        throw new AppError({
          statusCode: 401,
          code: 'UNAUTHORIZED',
          message: 'Empty authentication token.',
        });
      }

      const verifiedUser = await verifyToken(token);
      if (!verifiedUser || !verifiedUser.id || !verifiedUser.role) {
        throw new AppError({
          statusCode: 401,
          code: 'UNAUTHORIZED',
          message: 'Verified user profile is incomplete.',
        });
      }

      req.user = {
        id: verifiedUser.id,
        full_name: verifiedUser.full_name,
        email: verifiedUser.email,
        role: verifiedUser.role,
      };

      return next();
    } catch (err) {
      return next(err);
    }
  };

  const requireRoles = (...allowedRoles) => {
    return (req, _res, next) => {
      if (!req.user) {
        return next(
          new AppError({
            statusCode: 401,
            code: 'UNAUTHORIZED',
            message: 'Authentication is required.',
          })
        );
      }

      if (!allowedRoles.includes(req.user.role)) {
        return next(
          new AppError({
            statusCode: 403,
            code: 'FORBIDDEN_ROLE',
            message: `Editorial action requires one of roles: ${allowedRoles.join(', ')}.`,
          })
        );
      }

      return next();
    };
  };

  return { authenticate, requireRoles };
};
