import type { ProtectedTestResponse } from "@virallens/shared";
import { Router } from "express";
import { getAuthUser, requireAuth } from "../../middleware/require-auth.js";
import { asyncHandler } from "../../utils/async-handler.js";

export const protectedRouter = Router();

protectedRouter.get(
  "/test",
  requireAuth,
  asyncHandler(async (request, response) => {
    const body: ProtectedTestResponse = {
      success: true,
      message: "Authenticated successfully",
      userId: getAuthUser(request).id,
    };
    response.status(200).json(body);
  }),
);
