import { interrupt } from "@langchain/langgraph";
import type { AgentState } from "@/agents/state";
import { AppError } from "@/lib/errors";

export interface ApprovalResumePayload {
  action: "approve" | "reject";
  reviewer?: string;
  reason?: string;
}

export async function approvalInterrupt(
  state: AgentState,
): Promise<Partial<AgentState>> {
  if (
    !state.selectedProduct ||
    !state.pinCopy ||
    !state.imagePath ||
    !state.templateName
  ) {
    throw new AppError(
      "approvalInterrupt requires complete draft content before interrupt.",
    );
  }

  const resumePayload = interrupt({
    stage: "awaiting_approval",
    boardId: state.targetBoardId,
    templateName: state.templateName,
    pinTitle: state.pinCopy.title,
    pinDescription: state.pinCopy.description,
    imagePath: state.imagePath,
    affiliateLink: state.selectedProduct.affiliateLink,
    trend: state.targetTrend,
  }) as ApprovalResumePayload;

  if (resumePayload?.action === "approve") {
    return {
      status: "approved",
      error: null,
    };
  }

  if (resumePayload?.action === "reject") {
    return {
      status: "rejected",
      error: resumePayload.reason ?? null,
    };
  }

  return {
    status: "failed",
    error: "Invalid approval resume payload supplied to graph.",
  };
}
