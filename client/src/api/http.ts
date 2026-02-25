export interface ApiError {
  error: {
    message: string;
    fields?: Record<string, string>;
  };
}

export function throwApiError(body: ApiError, status: number): never {
  const error = new Error(body.error.message) as Error & { status: number; fields?: Record<string, string> };
  error.status = status;
  error.fields = body.error.fields;
  throw error;
}
