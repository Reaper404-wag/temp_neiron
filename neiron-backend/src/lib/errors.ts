export class AppError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public code?: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export class AuthError extends AppError {
  constructor(message = "Unauthorized", code = "UNAUTHORIZED") {
    super(401, message, code);
    this.name = "AuthError";
  }
}

export class RateLimitError extends AppError {
  constructor(
    public retryAfter: number,
    message = "Rate limit exceeded",
  ) {
    super(429, message, "RATE_LIMITED");
    this.name = "RateLimitError";
  }
}

export class ProviderError extends AppError {
  constructor(
    public provider: string,
    message: string,
    statusCode = 502,
  ) {
    super(statusCode, message, "PROVIDER_ERROR");
    this.name = "ProviderError";
  }
}
