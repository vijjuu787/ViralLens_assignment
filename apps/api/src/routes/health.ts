import type { HealthResponse } from "@virallens/shared";
import { Router } from "express";

export const healthRouter = Router();

healthRouter.get("/", (_request, response) => {
  const body: HealthResponse = {
    success: true,
    message: "ViralLens API is running",
    timestamp: new Date().toISOString(),
  };

  response.status(200).json(body);
});
