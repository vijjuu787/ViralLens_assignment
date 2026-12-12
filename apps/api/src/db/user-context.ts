import { z } from "zod";
import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../config/prisma.js";
import { HttpError } from "../middleware/error-handler.js";

const userIdSchema = z.uuid();

/**
 * Runs queries in a transaction that sets `app.current_user_id` for that
 * transaction only. `set_config(..., true)` is cleared on commit or rollback,
 * so a pooled connection cannot keep the previous request's user id.
 *
 * Workers must use this with the document owner's id from the trusted job
 * payload. The worker database login is `virallens_worker`, which has no
 * BYPASSRLS privilege and is not the table owner.
 */
export async function withUserContext<T>(
  userId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  const parsed = userIdSchema.safeParse(userId);
  if (!parsed.success) {
    throw new HttpError(401, "Authentication required");
  }

  const authenticatedUserId = parsed.data;

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_user_id', ${authenticatedUserId}, true)`;
    return fn(tx);
  });
}
