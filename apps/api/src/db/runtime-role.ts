import { prisma } from "../config/prisma.js";

interface RoleRow {
  rolsuper: boolean;
  rolbypassrls: boolean;
  role_name: string;
}

type RoleClient = {
  $queryRaw: typeof prisma.$queryRaw;
};

export async function assertRuntimeRoleEnforcesRls(client: RoleClient = prisma): Promise<void> {
  let rows: RoleRow[];

  try {
    rows = await client.$queryRaw<RoleRow[]>`
      SELECT rolsuper, rolbypassrls, current_user AS role_name
      FROM pg_roles
      WHERE rolname = current_user
    `;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown database error";
    throw new Error(
      `Could not verify the database runtime role. ${message.replace(/postgres(?:ql)?:\/\/\S+/gi, "postgresql://[redacted]")}`,
    );
  }

  const role = rows[0];
  if (!role || role.rolsuper || role.rolbypassrls) {
    throw new Error(
      `Database role "${role?.role_name ?? "unknown"}" bypasses row-level security. DATABASE_APP_URL must be the virallens_app login, not the migration superuser.`,
    );
  }
}
