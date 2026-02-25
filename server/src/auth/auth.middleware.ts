import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AuthenticationError } from '../lib/errors.js';

declare global {
  namespace Express {
    interface Request {
      user?: { userId: string };
    }
  }
}

export function verifyAccessToken(token: string): { userId: string } {
  try {
    const payload = jwt.verify(token, process.env.JWT_ACCESS_SECRET!) as jwt.JwtPayload;
    return { userId: payload.userId };
  } catch {
    throw new AuthenticationError('Authentication required');
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.accessToken;
  if (!token) {
    res.status(401).json({ error: { message: 'Authentication required' } });
    return;
  }

  try {
    const { userId } = verifyAccessToken(token);
    req.user = { userId };
    next();
  } catch {
    res.status(401).json({ error: { message: 'Authentication required' } });
  }
}
