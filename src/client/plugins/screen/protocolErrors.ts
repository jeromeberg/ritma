import { errorText } from "../../../shared/errorText.ts";

const FAILED = -32000;
const NOT_FOUND = -32601;
const INVALID_PARAMS = -32602;

class ProtocolError extends Error {
  readonly code: number;
  constructor(code: number, message: string) {
    super(message);
    this.code = code;
  }
}

export const invalidParams = (message: string) => new ProtocolError(INVALID_PARAMS, message);
export const tooManyRequests = () => new ProtocolError(FAILED, "Too many requests at once");
export const unknownMethod = () => new ProtocolError(NOT_FOUND, "Method not found");
export const describeFailure = (error: unknown) => ({
  code: error instanceof ProtocolError ? error.code : FAILED,
  message: errorText(error),
});
