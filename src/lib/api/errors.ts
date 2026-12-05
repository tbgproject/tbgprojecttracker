/** Consistent API error shape: { error: { code, message } } */
export type ApiErrorBody = {
  error: { code: string; message: string; fields?: Record<string, string> };
};

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const Errors = {
  unauthenticated: () => new ApiError(401, "unauthenticated", "Please sign in again."),
  forbidden: (what = "do that") =>
    new ApiError(403, "forbidden", `You don't have permission to ${what}.`),
  notFound: (what = "Item") => new ApiError(404, "not_found", `${what} not found.`),
  invalid: (message: string, fields?: Record<string, string>) =>
    new ApiError(400, "invalid_input", message, fields),
  conflict: (message: string) => new ApiError(409, "conflict", message),
};
