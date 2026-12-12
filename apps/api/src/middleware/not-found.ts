import type { RequestHandler } from "express";
import type { ApiErrorResponse } from "@virallens/shared";

export const notFoundHandler: RequestHandler = (_request, response) => {
  const body: ApiErrorResponse = {
    success: false,
    message: "Route not found",
  };
  response.status(404).json(body);
};
