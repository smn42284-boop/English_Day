import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';
import { BadRequestError } from './error-handler.js';

export function validate(schema: ZodType, source: 'body' | 'query' | 'params'): RequestHandler {
  return (request, _response, next) => {
    const result = schema.safeParse(request[source]);
    if (!result.success) {
      const issue = result.error.issues[0];
      next(new BadRequestError(issue?.message ?? 'Invalid request', { issues: result.error.issues }));
      return;
    }
    Object.assign(request[source], result.data);
    next();
  };
}
