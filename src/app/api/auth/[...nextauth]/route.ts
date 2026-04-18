import { NextResponse } from "next/server";
import NextAuth from "next-auth";
import { authOptions, hasPinterestOAuthConfig } from "@/lib/auth-options";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const nextAuthHandler = NextAuth(authOptions);
type NextAuthRouteContext = {
  params: {
    nextauth: string[];
  };
};

function unconfiguredResponse() {
  return NextResponse.json(
    {
      ok: false,
      error:
        "Pinterest OAuth is not configured. Set PINTEREST_APP_ID and PINTEREST_APP_SECRET.",
    },
    { status: 503 },
  );
}

export async function GET(
  request: Request,
  context: NextAuthRouteContext,
): Promise<Response> {
  if (!hasPinterestOAuthConfig()) {
    return unconfiguredResponse();
  }

  return nextAuthHandler(request, context);
}

export async function POST(
  request: Request,
  context: NextAuthRouteContext,
): Promise<Response> {
  if (!hasPinterestOAuthConfig()) {
    return unconfiguredResponse();
  }

  return nextAuthHandler(request, context);
}
