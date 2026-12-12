import { Router } from "express";
import { asyncHandler } from "../../utils/async-handler.js";
import { loginRateLimit } from "../../middleware/rate-limit.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { validateBody } from "../../middleware/validate-request.js";
import { loginHandler, logoutHandler, meHandler, signupHandler } from "./auth.controller.js";
import { loginSchema, signupSchema } from "./auth.validation.js";

export const authRouter = Router();

authRouter.post("/signup", validateBody(signupSchema), asyncHandler(signupHandler));
authRouter.post("/login", loginRateLimit, validateBody(loginSchema), asyncHandler(loginHandler));
authRouter.post("/logout", asyncHandler(logoutHandler));
authRouter.get("/me", requireAuth, asyncHandler(meHandler));
