import type { ApiErrorResponse } from "@virallens/shared";
import axios, { type AxiosError } from "axios";
import type { EndpointContract } from "@/lib/api/endpoints";

export class MissingEndpointError extends Error {
  readonly endpoint: EndpointContract;
  readonly apiMessage: string;

  constructor(endpoint: EndpointContract, apiMessage: string) {
    super(`${endpoint.method} ${endpoint.path} is not available.`);
    this.name = "MissingEndpointError";
    this.endpoint = endpoint;
    this.apiMessage = apiMessage;
  }
}

export function isUnauthorized(error: unknown): error is AxiosError {
  return axios.isAxiosError(error) && error.response?.status === 401;
}

export function isRequestCanceled(error: unknown): boolean {
  return axios.isCancel(error) || (axios.isAxiosError(error) && error.code === "ERR_CANCELED");
}

export function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof MissingEndpointError) {
    return error.message;
  }

  if (axios.isAxiosError(error)) {
    const data = error.response?.data;
    if (isApiError(data)) {
      if (data.issues && data.issues.length > 0) {
        return data.issues.map((issue) => issue.message).join(" ");
      }
      return data.message;
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}

export function enrichError(error: unknown, endpoint: EndpointContract): unknown {
  if (isRequestCanceled(error)) {
    return error;
  }

  if (axios.isAxiosError(error) && error.response?.status === 404) {
    const data = error.response.data;
    const apiMessage = isApiError(data) ? data.message : "Route not found";
    return new MissingEndpointError(endpoint, apiMessage);
  }

  return error;
}

function isApiError(value: unknown): value is ApiErrorResponse {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as { success?: unknown; message?: unknown };
  return candidate.success === false && typeof candidate.message === "string";
}
