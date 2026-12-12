import type { AuthUser } from "@virallens/shared";
import bcrypt from "bcrypt";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../config/prisma.js";
import { HttpError } from "../../middleware/error-handler.js";
import { loginSchema, signupSchema, type LoginInput, type SignupInput } from "./auth.validation.js";

const BCRYPT_COST = 12;
const DUMMY_PASSWORD_HASH = bcrypt.hashSync("virallens-invalid-credential-placeholder", BCRYPT_COST);
const INVALID_CREDENTIALS = "Invalid email or password";

const publicUserSelect = {
  id: true,
  name: true,
  email: true,
} as const;

function toAuthUser(user: AuthUser): AuthUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
  };
}

export async function signup(input: SignupInput): Promise<AuthUser> {
  const existing = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });

  if (existing) {
    throw new HttpError(409, "An account with that email already exists");
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);

  try {
    const user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
      },
      select: publicUserSelect,
    });

    return toAuthUser(user);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new HttpError(409, "An account with that email already exists");
    }
    throw error;
  }
}

export async function login(input: LoginInput): Promise<AuthUser> {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
  });

  const passwordMatches = user
    ? await bcrypt.compare(input.password, user.passwordHash)
    : await bcrypt.compare(input.password, DUMMY_PASSWORD_HASH).then(() => false);

  if (!user || !passwordMatches) {
    throw new HttpError(401, INVALID_CREDENTIALS);
  }

  return toAuthUser(user);
}

export function parseSignup(input: unknown): SignupInput {
  return signupSchema.parse(input);
}

export function parseLogin(input: unknown): LoginInput {
  return loginSchema.parse(input);
}
