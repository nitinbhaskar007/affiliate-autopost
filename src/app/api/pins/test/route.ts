import { NextResponse } from "next/server";
import { getEnv } from "@/config/env";
import { injectDisclosure } from "@/lib/disclosure";
import { ConfigurationError, PinterestApiError } from "@/lib/errors";
import { createPin } from "@/lib/pinterest-client";

export const runtime = "nodejs";

const TEST_PIN_IMAGE_URL =
  "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1000&q=80";

export async function GET() {
  return NextResponse.json({
    ok: true,
    route: "/api/pins/test",
    method: "POST",
    message:
      "Send a POST request to this endpoint after configuring Pinterest credentials in .env.local.",
  });
}

export async function POST() {
  try {
    const env = getEnv();
    const [boardId] = env.PINTEREST_BOARD_IDS;

    if (!boardId) {
      throw new ConfigurationError(
        "Add at least one board ID to PINTEREST_BOARD_IDS before calling the test route.",
      );
    }

    const pin = await createPin({
      title: "Phase 1 validation pin",
      description: injectDisclosure(
        "Walking skeleton check for the Pinterest affiliate auto-poster.",
      ),
      affiliateLink: "https://www.amazon.in/dp/B0CZ3P5R4H?tag=yourtrackingid-21",
      boardId,
      imageUrl: TEST_PIN_IMAGE_URL,
      altText: "Warm desk setup scene used to validate Pinterest publishing.",
    });

    return NextResponse.json(
      {
        ok: true,
        message: "Test pin created successfully.",
        pin,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof ConfigurationError) {
      return NextResponse.json(
        {
          ok: false,
          error: error.message,
        },
        { status: 500 },
      );
    }

    if (error instanceof PinterestApiError) {
      return NextResponse.json(
        {
          ok: false,
          error: error.message,
          details: error.details,
        },
        { status: error.status },
      );
    }

    return NextResponse.json(
      {
        ok: false,
        error: "Unexpected error while attempting to create the test pin.",
      },
      { status: 500 },
    );
  }
}
