export class AppError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class ConfigurationError extends AppError {}
export class RequestValidationError extends AppError {}

export class PinterestApiError extends AppError {
  constructor(
    public readonly status: number,
    public readonly details: string,
  ) {
    super(`Pinterest API request failed with status ${status}.`);
  }
}

export class AmazonRssError extends AppError {
  constructor(message: string) {
    super(message);
  }
}
