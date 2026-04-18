import { MIN_BOARDS_ROTATION } from "@/config/constants";
import { ConfigurationError } from "@/lib/errors";

export function pickBoardId(
  boardIds: string[],
  recentBoardIds: string[],
): string {
  const uniqueBoardIds = Array.from(new Set(boardIds.filter(Boolean)));

  if (uniqueBoardIds.length < MIN_BOARDS_ROTATION) {
    throw new ConfigurationError(
      `PINTEREST_BOARD_IDS must include at least ${MIN_BOARDS_ROTATION} unique board IDs.`,
    );
  }

  const usageCount = new Map<string, number>(
    uniqueBoardIds.map((boardId) => [boardId, 0]),
  );

  for (const boardId of recentBoardIds) {
    if (usageCount.has(boardId)) {
      usageCount.set(boardId, (usageCount.get(boardId) ?? 0) + 1);
    }
  }

  const minUsage = Math.min(...Array.from(usageCount.values()));
  const leastUsedBoards = uniqueBoardIds.filter(
    (boardId) => usageCount.get(boardId) === minUsage,
  );

  const randomIndex = Math.floor(Math.random() * leastUsedBoards.length);
  return leastUsedBoards[randomIndex];
}
