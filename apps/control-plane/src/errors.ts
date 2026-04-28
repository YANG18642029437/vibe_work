export class AppError extends Error {
  public readonly code: string;
  public readonly statusCode: number;

  public constructor(code: string, message: string, statusCode = 500) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
  }
}

export const asAppError = (error: unknown): AppError => {
  if (error instanceof AppError) {
    return error;
  }
  if (error instanceof Error) {
    return new AppError("INTERNAL_ERROR", error.message, 500);
  }
  return new AppError("INTERNAL_ERROR", "unknown error", 500);
};

export const ensure = (condition: unknown, code: string, message: string, statusCode = 400): void => {
  if (!condition) {
    throw new AppError(code, message, statusCode);
  }
};
