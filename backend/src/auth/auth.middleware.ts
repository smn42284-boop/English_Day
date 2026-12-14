import type { NextFunction, Request, Response } from 'express';
import type { EmployeeIdentity } from '../domain/types.js';

export interface AuthEnvironment {
  NODE_ENV: string;
  entraEnabled: boolean;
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

export function attachIdentity(env: AuthEnvironment) {
  return (request: Request, _response: Response, next: NextFunction) => {
    if (env.entraEnabled) {
      const bearer = request.headers.authorization?.match(/^Bearer\s+(.+)$/i);
      if (!bearer) {
        next();
        return;
      }
      // Entra validation is a future integration point. No fake identity is
      // accepted as a production identity.
      next();
      return;
    }

    if (env.NODE_ENV === 'production') {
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
    response.status(401).json({ error:{ code:'UNAUTHENTICATED', message:'Authentication required.', details:null, requestId:request.headers['x-request-id'] ?? null } });
    return;
  }
  next();
}

export function requireAdmin(request: Request, response: Response, next: NextFunction) {
  if (!request.identity) {
    response.status(401).json({ error:{ code:'UNAUTHENTICATED', message:'Authentication required.', details:null, requestId:request.headers['x-request-id'] ?? null } });
    return;
  }
  if (!request.identity.roles.includes('admin')) {
    response.status(403).json({ error:{ code:'FORBIDDEN', message:'Administrator role required.', details:null, requestId:request.headers['x-request-id'] ?? null } });
    return;
  }
  next();
}
