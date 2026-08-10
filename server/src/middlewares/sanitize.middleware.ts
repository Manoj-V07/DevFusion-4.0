import { Request, Response, NextFunction } from 'express';

const sanitizeString = (str: string): string => {
  return str
    .replace(/<script[^>]*>([\s\S]*?)<\/script>/gi, '') // strip script blocks
    .replace(/<\/?[^>]+(>|$)/g, '') // strip html tags
    .trim();
};

const sanitizeInput = (val: any): any => {
  if (typeof val === 'string') {
    return sanitizeString(val);
  }
  if (Array.isArray(val)) {
    return val.map(sanitizeInput);
  }
  if (val !== null && typeof val === 'object') {
    // Avoid mutating binary/Date/ObjectID buffers
    if (
      val.constructor && 
      ['ObjectId', 'Date', 'Buffer', 'RegExp'].includes(val.constructor.name)
    ) {
      return val;
    }
    const sanitizedObj: any = {};
    for (const key in val) {
      if (Object.prototype.hasOwnProperty.call(val, key)) {
        sanitizedObj[key] = sanitizeInput(val[key]);
      }
    }
    return sanitizedObj;
  }
  return val;
};

/**
 * Strips script tags and HTML tags recursively from req.body, req.query, and req.params
 */
export const sanitizeMiddleware = (req: Request, res: Response, next: NextFunction) => {
  if (req.body) {
    req.body = sanitizeInput(req.body);
  }
  if (req.query) {
    req.query = sanitizeInput(req.query);
  }
  if (req.params) {
    req.params = sanitizeInput(req.params);
  }
  next();
};
