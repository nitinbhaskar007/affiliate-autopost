import { NextResponse } from "next/server";
import type { PinStatus } from "@prisma/client";
import { getServerSession } from "next-auth";
import { z } from "zod";
import { resumePinGenerationGraph } from "@/agents/graph";
import type { ApprovalResumePayload } from "@/agents/nodes/approval-interrupt";
import {
  authOptions,
  getSessionReviewerName,
  hasPinterestOAuthConfig,
  isAuthRequired,
} from "@/lib/auth-options";
import { injectDisclosure } from "@/lib/disclosure";
import { RequestValidationError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const querySchema = z.object({
  status: z
    .enum(["pending", "approved", "rejected", "published", "failed", "all"])
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

const actionSchema = z
  .object({
    pinId: z.string().trim().min(1),
    action: z.enum(["approve", "reject"]),
    reviewer: z.string().trim().min(1).max(120).optional(),
    reason: z.string().trim().min(3).max(500).optional(),
    edits: z
      .object({
        title: z.string().trim().min(3).max(100).optional(),
        description: z.string().trim().min(3).max(1200).optional(),
        link: z.string().url().optional(),
      })
      .optional(),
  })
  .strict();

function toPinStatus(
  status: z.infer<typeof querySchema>["status"],
): PinStatus | undefined {
  if (!status || status === "all") {
    return undefined;
  }

  const map: Record<Exclude<typeof status, undefined | "all">, PinStatus> = {
    pending: "PENDING_APPROVAL",
    approved: "APPROVED",
    rejected: "REJECTED",
    published: "PUBLISHED",
    failed: "FAILED",
  };

  return map[status];
}

function parseBody(input: unknown): z.infer<typeof actionSchema> {
  const parsed = actionSchema.safeParse(input);
  if (!parsed.success) {
    throw new RequestValidationError("Invalid approval request payload.");
  }

  return parsed.data;
}

async function resolveReviewer(
  payloadReviewer: string | undefined,
): Promise<{
  ok: boolean;
  status?: number;
  error?: string;
  reviewer?: string;
}> {
  const authRequired = isAuthRequired();
  const oauthConfigured = hasPinterestOAuthConfig();

  if (authRequired && !oauthConfigured) {
    return {
      ok: false,
      status: 503,
      error:
        "AUTH_REQUIRED is enabled, but Pinterest OAuth is not configured. Set PINTEREST_APP_ID and PINTEREST_APP_SECRET.",
    };
  }

  const session = oauthConfigured ? await getServerSession(authOptions) : null;

  if (authRequired && !session) {
    return {
      ok: false,
      status: 401,
      error: "Approval actions require an authenticated Pinterest reviewer.",
    };
  }

  const reviewerFromSession = getSessionReviewerName(session);
  return {
    ok: true,
    reviewer: reviewerFromSession ?? payloadReviewer ?? "manual-reviewer",
  };
}

interface GraphResumeInfo {
  attempted: boolean;
  threadId: string | null;
  resumed: boolean;
  interrupted: boolean;
  status: string | null;
  warning: string | null;
  checkpointMode: "sqlite" | "memory" | null;
  checkpointPath: string | null;
}

async function resumeApprovalInGraph(params: {
  graphThreadId: string | null;
  action: ApprovalResumePayload["action"];
  reviewer: string;
  reason?: string;
}): Promise<GraphResumeInfo> {
  const { graphThreadId, action, reviewer, reason } = params;

  if (!graphThreadId) {
    return {
      attempted: false,
      threadId: null,
      resumed: false,
      interrupted: false,
      status: null,
      warning: "Pin has no graphThreadId. Skipped graph resume.",
      checkpointMode: null,
      checkpointPath: null,
    };
  }

  try {
    const graphResult = await resumePinGenerationGraph(graphThreadId, {
      action,
      reviewer,
      reason,
    });

    return {
      attempted: true,
      threadId: graphThreadId,
      resumed: true,
      interrupted: graphResult.interrupted,
      status: graphResult.state.status,
      warning: graphResult.interrupted
        ? "Graph remains interrupted after resume."
        : null,
      checkpointMode: graphResult.checkpoint.mode,
      checkpointPath: graphResult.checkpoint.path,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown graph resume failure.";
    return {
      attempted: true,
      threadId: graphThreadId,
      resumed: false,
      interrupted: false,
      status: null,
      warning: `Graph resume failed: ${message}`,
      checkpointMode: null,
      checkpointPath: null,
    };
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsedQuery = querySchema.safeParse({
    status: url.searchParams.get("status") ?? undefined,
    limit: url.searchParams.get("limit") ?? undefined,
  });

  if (!parsedQuery.success) {
    return NextResponse.json(
      {
        ok: false,
        error: "Invalid query params for approval list.",
        details: parsedQuery.error.flatten(),
      },
      { status: 400 },
    );
  }

  const status = toPinStatus(parsedQuery.data.status);
  const limit = parsedQuery.data.limit ?? 20;

  const pendingPins = await prisma.pin.findMany({
    where: status ? { status } : undefined,
    orderBy: {
      createdAt: "desc",
    },
    take: limit,
    include: {
      product: {
        select: {
          asin: true,
          title: true,
          imageUrl: true,
          rating: true,
          priceText: true,
          category: true,
        },
      },
    },
  });

  return NextResponse.json({
    ok: true,
    filters: {
      status: parsedQuery.data.status ?? "all",
      limit,
    },
    items: pendingPins,
  });
}

export async function POST(request: Request) {
  try {
    const payload = parseBody(await request.json().catch(() => ({})));
    const reviewerResolution = await resolveReviewer(payload.reviewer);
    if (!reviewerResolution.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: reviewerResolution.error,
        },
        { status: reviewerResolution.status ?? 401 },
      );
    }

    const reviewer = reviewerResolution.reviewer ?? "manual-reviewer";

    const existingPin = await prisma.pin.findUnique({
      where: { id: payload.pinId },
    });

    if (!existingPin) {
      return NextResponse.json(
        {
          ok: false,
          error: "Pin not found.",
        },
        { status: 404 },
      );
    }

    if (existingPin.status === "PUBLISHED") {
      return NextResponse.json(
        {
          ok: false,
          error: "Published pins cannot be edited in approval.",
        },
        { status: 409 },
      );
    }

    const graphResume = await resumeApprovalInGraph({
      graphThreadId: existingPin.graphThreadId,
      action: payload.action,
      reviewer,
      reason: payload.reason,
    });

    if (payload.action === "approve") {
      const editedTitle = payload.edits?.title ?? existingPin.title;
      const editedDescription =
        payload.edits?.description ?? existingPin.description;
      const editedLink = payload.edits?.link ?? existingPin.link;
      const finalDescription = injectDisclosure(editedDescription);

      const updatedPin = await prisma.$transaction(async (tx) => {
        const updated = await tx.pin.update({
          where: {
            id: payload.pinId,
          },
          data: {
            title: editedTitle,
            description: finalDescription,
            link: editedLink,
            status: "APPROVED",
            approvedBy: reviewer,
            approvedAt: new Date(),
          },
        });

        await tx.postHistory.create({
          data: {
            pinId: payload.pinId,
            productId: existingPin.productId ?? undefined,
            boardId: existingPin.boardId,
            outcome: "SKIPPED",
            message: "Approved in approval queue and ready for publish.",
          },
        });

        return updated;
      });

      return NextResponse.json({
        ok: true,
        action: "approve",
        message: "Pin approved and ready for publish.",
        graph: graphResume,
        pin: updatedPin,
      });
    }

    const rejectedPin = await prisma.$transaction(async (tx) => {
      const updated = await tx.pin.update({
        where: {
          id: payload.pinId,
        },
        data: {
          status: "REJECTED",
          approvedBy: reviewer,
          approvedAt: null,
        },
      });

      await tx.postHistory.create({
        data: {
          pinId: payload.pinId,
          productId: existingPin.productId ?? undefined,
          boardId: existingPin.boardId,
          outcome: "REJECTED",
          message: payload.reason ?? "Rejected in approval queue.",
        },
      });

      return updated;
    });

    return NextResponse.json({
      ok: true,
      action: "reject",
      message: "Pin rejected.",
      graph: graphResume,
      pin: rejectedPin,
    });
  } catch (error) {
    if (error instanceof RequestValidationError) {
      return NextResponse.json(
        {
          ok: false,
          error: error.message,
        },
        { status: 400 },
      );
    }

    return NextResponse.json(
      {
        ok: false,
        error: "Unexpected error while processing approval action.",
      },
      { status: 500 },
    );
  }
}
