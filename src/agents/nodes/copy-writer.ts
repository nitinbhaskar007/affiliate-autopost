import type { AgentState } from "@/agents/state";
import { AppError } from "@/lib/errors";
import { buildDraftPinCopy } from "@/lib/pin-copy";

export async function copyWriter(
  state: AgentState,
): Promise<Partial<AgentState>> {
  if (!state.selectedProduct) {
    throw new AppError("copyWriter requires a selected product.");
  }

  const pinCopy = buildDraftPinCopy({
    productTitle: state.selectedProduct.title,
    category: state.selectedProduct.category,
    priceText: state.selectedProduct.price,
    trend: state.targetTrend,
  });

  return {
    pinCopy,
    status: "copy_ready",
    error: null,
  };
}
