import { type Response } from 'express';
import { ZodError } from 'zod';
import { ConflictError, AuthenticationError, AuthorizationError, BadRequestError, NotFoundError } from './errors.js';

export function handleError(error: unknown, res: Response) {
  if (error instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of error.issues) {
      const field = issue.path.join('.');
      fields[field] = issue.message;
    }
    res.status(400).json({ error: { message: 'Validation failed', fields } });
    return;
  }
  if (error instanceof BadRequestError) {
    res.status(400).json({ error: { message: error.message } });
    return;
  }
  if (error instanceof ConflictError) {
    res.status(409).json({ error: { message: error.message } });
    return;
  }
  if (error instanceof AuthenticationError) {
    res.status(401).json({ error: { message: error.message } });
    return;
  }
  if (error instanceof AuthorizationError) {
    res.status(403).json({ error: { message: error.message } });
    return;
  }
  if (error instanceof NotFoundError) {
    res.status(404).json({ error: { message: error.message } });
    return;
  }
  console.error(error);
  res.status(500).json({ error: { message: 'Internal server error' } });
}
