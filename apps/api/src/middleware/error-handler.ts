import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import type { ApiErrorResponse, ApiValidationIssue } from "@virallens/shared";
import { Prisma } from "../generated/prisma/client.js";

export class HttpError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = "HttpError";
    this.statusCode = statusCode;
  }
}

function sendError(
  response: Parameters<ErrorRequestHandler>[2],
  statusCode: number,
  message: string,
  issues?: ApiValidationIssue[],
) {
  const body: ApiErrorResponse = {
    success: false,
    message,
    ...(issues && issues.length > 0 ? { issues } : {}),
  };
  response.status(statusCode).json(body);
}

function validationIssues(error: ZodError): ApiValidationIssue[] {
  return error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
}

function isRlsError(error: unknown): boolean {
  return error instanceof Error && error.message.includes("row-level security");
}

export const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  if (error instanceof ZodError) {
    sendError(response, 400, "Validation failed", validationIssues(error));
    return;
  }

  if (error instanceof HttpError) {
    sendError(response, error.statusCode, error.message);
    return;
  }

  if (error instanceof SyntaxError && "body" in error) {
    sendError(response, 400, "Invalid JSON");
    return;
  }

  if (isRlsError(error)) {
    console.error("Row-level security rejected a write");
    sendError(response, 404, "Resource not found");
    return;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    const target = error.meta?.target;
    const targetText = Array.isArray(target) ? target.join(",") : String(target ?? "");
    if (targetText.includes("email")) {
      sendError(response, 409, "An account with that email already exists");
      return;
    }
    sendError(response, 409, "Conflict");
    return;
  }

  if (error instanceof Error) {
    console.error(error.name);
  } else {
    console.error("Unhandled error");
  }
  sendError(response, 500, "Internal server error");
};
