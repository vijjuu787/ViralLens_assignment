import { AxiosError, AxiosHeaders } from "axios";

export function httpError(status: number, message: string) {
  return new AxiosError(message, "ERR_BAD_REQUEST", undefined, undefined, {
    status,
    statusText: String(status),
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: { success: false, message },
  });
}
