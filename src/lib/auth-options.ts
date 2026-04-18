import type { NextAuthOptions, Session } from "next-auth";
import type { OAuthConfig } from "next-auth/providers/oauth";

interface PinterestUserProfile {
  account_id: string;
  username?: string;
  profile_image?: string;
}

const DEFAULT_PINTEREST_AUTHORIZATION_URL = "https://www.pinterest.com/oauth/";
const DEFAULT_PINTEREST_TOKEN_URL = "https://api.pinterest.com/v5/oauth/token";
const DEFAULT_PINTEREST_USERINFO_URL = "https://api.pinterest.com/v5/user_account";
const DEFAULT_PINTEREST_SCOPES =
  "boards:read,pins:read,pins:write,user_accounts:read";

function normalizeEnvValue(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) {
    return undefined;
  }

  return trimmed;
}

function resolvePinterestScopes(): string {
  return (
    normalizeEnvValue(process.env.PINTEREST_OAUTH_SCOPES) ??
    DEFAULT_PINTEREST_SCOPES
  );
}

export function isAuthRequired(): boolean {
  return (process.env.AUTH_REQUIRED ?? "false").trim().toLowerCase() === "true";
}

export function hasPinterestOAuthConfig(): boolean {
  return Boolean(
    normalizeEnvValue(process.env.PINTEREST_APP_ID) &&
      normalizeEnvValue(process.env.PINTEREST_APP_SECRET),
  );
}

export function getSessionReviewerName(session: Session | null): string | null {
  const candidate = session?.user?.email ?? session?.user?.name ?? null;
  const normalized = candidate?.trim() ?? "";
  return normalized.length > 0 ? normalized : null;
}

function pinterestProvider(): OAuthConfig<PinterestUserProfile> {
  return {
    id: "pinterest",
    name: "Pinterest",
    type: "oauth",
    clientId: normalizeEnvValue(process.env.PINTEREST_APP_ID) ?? "",
    clientSecret: normalizeEnvValue(process.env.PINTEREST_APP_SECRET) ?? "",
    authorization: {
      url:
        normalizeEnvValue(process.env.PINTEREST_AUTHORIZATION_URL) ??
        DEFAULT_PINTEREST_AUTHORIZATION_URL,
      params: {
        scope: resolvePinterestScopes(),
      },
    },
    token: {
      url:
        normalizeEnvValue(process.env.PINTEREST_TOKEN_URL) ??
        DEFAULT_PINTEREST_TOKEN_URL,
    },
    userinfo: {
      url:
        normalizeEnvValue(process.env.PINTEREST_USERINFO_URL) ??
        DEFAULT_PINTEREST_USERINFO_URL,
    },
    client: {
      token_endpoint_auth_method: "client_secret_basic",
    },
    checks: ["state"],
    profile(profile) {
      return {
        id: profile.account_id,
        name: profile.username ?? "Pinterest User",
        email: null,
        image: profile.profile_image ?? null,
      };
    },
  };
}

export const authOptions: NextAuthOptions = {
  session: {
    strategy: "jwt",
  },
  providers: [pinterestProvider()],
  callbacks: {
    async session({ session, token }) {
      if (!session.user) {
        return session;
      }

      session.user.name =
        session.user.name ?? (typeof token.name === "string" ? token.name : null);
      session.user.image =
        session.user.image ??
        (typeof token.picture === "string" ? token.picture : null);
      return session;
    },
  },
};
