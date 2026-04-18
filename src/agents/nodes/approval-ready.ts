import type { AgentState } from "@/agents/state";
import { AppError } from "@/lib/errors";

export async function approvalReady(
  state: AgentState,
): Promise<Partial<AgentState>> {
  if (!state.selectedProduct || !state.pinCopy || !state.imagePath) {
    throw new AppError(
      "approvalReady requires product, copy, and rendered image path.",
    );
  }

  return {
    status: "awaiting_approval",
    error: null,
  };
}
