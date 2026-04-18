import type { AgentState } from "@/agents/state";
import { pickBoardId } from "@/lib/board-rotation";
import { renderPinImage } from "@/lib/designer";
import { AppError } from "@/lib/errors";
import { pickNextTemplate } from "@/lib/template-rotation";

export async function imageDesigner(
  state: AgentState,
): Promise<Partial<AgentState>> {
  if (!state.selectedProduct || !state.pinCopy) {
    throw new AppError("imageDesigner requires selected product and pin copy.");
  }

  const targetBoardId =
    state.requestedBoardId ??
    pickBoardId(state.boardOptions, state.recentBoardIds);
  const templateName = pickNextTemplate(state.previousTemplateName);

  const imageResult = await renderPinImage({
    templateName,
    pinTitle: state.pinCopy.title,
    pinDescription: state.pinCopy.description,
    productTitle: state.selectedProduct.title,
    productPrice: state.selectedProduct.price,
    productImageUrl: state.selectedProduct.imageUrl,
    trendLabel: state.targetTrend,
  });

  return {
    targetBoardId,
    templateName,
    imagePath: imageResult.relativeImagePath,
    status: "image_ready",
    error: null,
  };
}
