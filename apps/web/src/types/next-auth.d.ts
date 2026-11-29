import type { DefaultSession } from "next-auth";

import type { AppUserRole } from "@/lib/auth/get-app-user-role";

declare module "next-auth" {
  interface Session {
    ssoSessionId?: string;
    needsAccountLink?: boolean;
    user: DefaultSession["user"] & {
      id: string;
      role?: AppUserRole;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    ssoSessionId?: string;
    role?: AppUserRole;
  }
}
