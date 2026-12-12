import { Router } from "express";
import { authRouter } from "../modules/auth/auth.routes.js";
import { conversationsRouter } from "../modules/conversations/conversations.routes.js";
import { documentsRouter } from "../modules/documents/documents.routes.js";
import { protectedRouter } from "../modules/protected/protected.routes.js";
import { healthRouter } from "./health.js";

export const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/protected", protectedRouter);
apiRouter.use("/documents", documentsRouter);
apiRouter.use("/conversations", conversationsRouter);
