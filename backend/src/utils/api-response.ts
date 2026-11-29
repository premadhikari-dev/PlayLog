import type { Response } from "express";

export type ValidationDetail = {
  field: string;
  message: string;
};

export function sendSuccess<T>(res: Response, statusCode: number, data: T) {
  return res.status(statusCode).json({ success: true, data });
}

export function sendFailure(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details?: ValidationDetail[],
) {
  return res.status(statusCode).json({
    success: false,
    error: { code, message, ...(details ? { details } : {}) },
  });
}
