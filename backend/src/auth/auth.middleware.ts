import type { NextFunction, Request, Response } from 'express';
import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from 'jose';
import type { EmployeeIdentity } from '../domain/types.js';
import { ApiError } from '../middleware/error-handler.js';

export interface AuthEnvironment {
  NODE_ENV: string;
  entraEnabled: boolean;
  entraTenantId: string;
  entraApiAudience: string;
  entraIssuer: string;
  entraRequiredScope: string;
  entraAdminRole: string;
  devAuthEnabled: boolean;
  devEmployeeId: string;
  devEmployeeName: string;
  devEmployeeDepartment: string;
  devAdmin: boolean;
}

declare global {
  namespace Express {
    interface Request {
      identity?: EmployeeIdentity;
    }
  }
}

function unauthorized(request: Request, response: Response) {
  response.status(401).json({ error:{ code:'UNAUTHENTICATED', message:'Authentication required.', details:null, requestId:request.headers['x-request-id'] ?? null } });
}

function isPublicEndpoint(request: Request): boolean {
  return request.method === 'GET'
    && ['/api/health', '/api/v1/health', '/api/v1/display'].includes(request.path);
}

function isInvalidTokenError(error: unknown): boolean {
  if (!(error instanceof errors.JOSEError)) return false;
  return [
    'ERR_JOSE_ALG_NOT_ALLOWED',
    'ERR_JWT_CLAIM_VALIDATION_FAILED',
    'ERR_JWT_EXPIRED',
    'ERR_JWT_INVALID',
    'ERR_JWS_INVALID',
    'ERR_JWS_SIGNATURE_VERIFICATION_FAILED',
    'ERR_JWKS_NO_MATCHING_KEY',
  ].includes(error.code);
}

export function attachIdentity(env: AuthEnvironment, keyResolver?: JWTVerifyGetKey) {
  const jwks = env.entraEnabled
    ? keyResolver ?? createRemoteJWKSet(new URL(`https://login.microsoftonline.com/${env.entraTenantId}/discovery/v2.0/keys`))
    : undefined;

  return async (request: Request, response: Response, next: NextFunction) => {
    if (isPublicEndpoint(request)) {
      next();
      return;
    }

    if (env.entraEnabled) {
      const bearer = request.headers.authorization?.match(/^Bearer\s+(\S+)$/i);
      const token = bearer?.[1];
      if (!token) {
        next();
        return;
      }
      if (!jwks) {
        next(new ApiError(503, 'Authentication provider is not configured.'));
        return;
      }

      try {
        const { payload } = await jwtVerify(token, jwks, {
          algorithms: ['RS256'],
          audience: env.entraApiAudience,
          issuer: env.entraIssuer,
          requiredClaims: ['exp'],
        });
        if (payload.tid !== env.entraTenantId || typeof payload.oid !== 'string' || !payload.oid) {
          next();
          return;
        }

        const scopes = typeof payload.scp === 'string' ? payload.scp.split(/\s+/) : [];
        const appRoles = Array.isArray(payload.roles) ? payload.roles.filter((role): role is string => typeof role === 'string') : [];
        const roles: string[] = [];
        if (scopes.includes(env.entraRequiredScope)) roles.push('employee');
        if (appRoles.includes(env.entraAdminRole)) roles.push('admin');

        request.identity = {
          employeeId: `${payload.tid}:${payload.oid}`,
          displayName: typeof payload.name === 'string' && payload.name ? payload.name : payload.oid,
          department: typeof payload.department === 'string' ? payload.department : '',
          roles,
        };
        next();
      } catch (error) {
        if (isInvalidTokenError(error)) {
          next();
          return;
        }
        if (error instanceof errors.JWKSTimeout) {
          next(new ApiError(503, 'Authentication provider is temporarily unavailable.'));
          return;
        }
        if (error instanceof errors.JOSEError) {
          next(new ApiError(503, 'Authentication provider returned an invalid response.'));
          return;
        }
        if (error instanceof TypeError) {
          next(new ApiError(503, 'Authentication provider is temporarily unavailable.'));
          return;
        }
        next(error);
      }
      return;
    }

    if (!env.devAuthEnabled || (env.NODE_ENV !== 'development' && env.NODE_ENV !== 'test')) {
      next();
      return;
    }

    request.identity = {
      employeeId: env.devEmployeeId,
      displayName: env.devEmployeeName,
      department: env.devEmployeeDepartment,
      roles: env.devAdmin ? ['employee', 'admin'] : ['employee'],
    };
    next();
  };
}

export function requireEmployee(request: Request, response: Response, next: NextFunction) {
  if (!request.identity) {
    unauthorized(request, response);
    return;
  }
  if (!request.identity.roles.includes('employee')) {
    response.status(403).json({ error:{ code:'FORBIDDEN', message:'Employee access scope required.', details:null, requestId:request.headers['x-request-id'] ?? null } });
    return;
  }
  next();
}

export function requireAdmin(request: Request, response: Response, next: NextFunction) {
  if (!request.identity) {
    unauthorized(request, response);
    return;
  }
  if (!request.identity.roles.includes('admin')) {
    response.status(403).json({ error:{ code:'FORBIDDEN', message:'Administrator role required.', details:null, requestId:request.headers['x-request-id'] ?? null } });
    return;
  }
  next();
}
