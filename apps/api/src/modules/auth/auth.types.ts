export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
}

declare global {
  // Express merges request fields through this namespace.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthenticatedUser;
    }
  }
}
