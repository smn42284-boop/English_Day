import type { ErrorRequestHandler, RequestHandler } from 'express';

export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

export class BadRequestError extends ApiError {
  constructor(message = 'Invalid request', details?: unknown) {
    super(400, message, details);
  }
}

export const notFoundHandler: RequestHandler = (request, _response, next) => {
  next(new ApiError(404, `Route not found: ${request.method} ${request.originalUrl}`));
};

export const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  const apiError = error instanceof ApiError ? error : new ApiError(500, 'Internal server error');

  if (!(error instanceof ApiError) && process.env.NODE_ENV !== 'test') {
    console.error(error);
  }

  response.status(apiError.statusCode).json({
    error: {
      message: apiError.message,
      ...(apiError.details ? { details: apiError.details } : {}),
    },
  });
};
