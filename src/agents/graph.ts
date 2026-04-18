import { mkdirSync } from "node:fs";
import path from "node:path";
import {
  Command,
  END,
  INTERRUPT,
  MemorySaver,
  START,
  StateGraph,
  isInterrupted,
} from "@langchain/langgraph";
import { SqliteSaver } from "@langchain/langgraph-checkpoint-sqlite";
import { MAX_AGENT_RETRIES } from "@/config/constants";
import { approvalInterrupt } from "@/agents/nodes/approval-interrupt";
import type { ApprovalResumePayload } from "@/agents/nodes/approval-interrupt";
import { approvalReady } from "@/agents/nodes/approval-ready";
import { copyWriter } from "@/agents/nodes/copy-writer";
import { imageDesigner } from "@/agents/nodes/image-designer";
import { productMatcher } from "@/agents/nodes/product-matcher";
import { trendSpotter } from "@/agents/nodes/trend-spotter";
import { PinGenerationStateAnnotation, type AgentState } from "@/agents/state";

function shouldRetryOrProceed(
  state: AgentState,
): "retrySpotter" | "proceedToWriter" | "exitNoMatch" {
  if (state.selectedProduct) {
    return "proceedToWriter";
  }

  if (state.retryCount >= MAX_AGENT_RETRIES) {
    return "exitNoMatch";
  }

  return "retrySpotter";
}

const workflow = new StateGraph(PinGenerationStateAnnotation)
  .addNode("spotter", trendSpotter)
  .addNode("matcher", productMatcher)
  .addNode("writer", copyWriter)
  .addNode("designer", imageDesigner)
  .addNode("approvalReady", approvalReady)
  .addNode("approvalInterrupt", approvalInterrupt)
  .addEdge(START, "spotter")
  .addEdge("spotter", "matcher")
  .addConditionalEdges("matcher", shouldRetryOrProceed, {
    retrySpotter: "spotter",
    proceedToWriter: "writer",
    exitNoMatch: END,
  })
  .addEdge("writer", "designer")
  .addEdge("designer", "approvalReady")
  .addEdge("approvalReady", "approvalInterrupt")
  .addEdge("approvalInterrupt", END);

interface GraphCheckpointInfo {
  mode: "sqlite" | "memory";
  path: string | null;
  warning: string | null;
}

function createGraphCheckpointer(): {
  checkpointer: MemorySaver | SqliteSaver;
  info: GraphCheckpointInfo;
} {
  const rawPath = process.env.GRAPH_CHECKPOINT_DB_PATH?.trim();
  const resolvedPath = rawPath && rawPath.length > 0
    ? rawPath
    : "prisma/graph-checkpoints.db";

  try {
    if (resolvedPath !== ":memory:") {
      const absolutePath = path.isAbsolute(resolvedPath)
        ? resolvedPath
        : path.resolve(process.cwd(), resolvedPath);
      mkdirSync(path.dirname(absolutePath), { recursive: true });

      return {
        checkpointer: SqliteSaver.fromConnString(absolutePath),
        info: {
          mode: "sqlite",
          path: absolutePath,
          warning: null,
        },
      };
    }

    return {
      checkpointer: SqliteSaver.fromConnString(":memory:"),
      info: {
        mode: "sqlite",
        path: ":memory:",
        warning: null,
      },
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Unknown checkpointer initialization failure.";

    return {
      checkpointer: new MemorySaver(),
      info: {
        mode: "memory",
        path: null,
        warning: `Fell back to MemorySaver. Graph resume will not survive process restarts. ${reason}`,
      },
    };
  }
}

const graphCheckpointer = createGraphCheckpointer();

export const pinGenerationApp = workflow.compile({
  checkpointer: graphCheckpointer.checkpointer,
});

export const pinGenerationCheckpointInfo: GraphCheckpointInfo =
  graphCheckpointer.info;

export interface RunPinGenerationGraphResult {
  state: AgentState;
  interrupted: boolean;
  interruptPayload: unknown;
  threadId: string;
  checkpoint: GraphCheckpointInfo;
}

function createThreadId(): string {
  const timestamp = Date.now();
  const randomToken = Math.random().toString(36).slice(2, 8);
  return `pin-generate-${timestamp}-${randomToken}`;
}

export async function runPinGenerationGraph(
  initialState: AgentState,
  threadId?: string,
): Promise<RunPinGenerationGraphResult> {
  const resolvedThreadId = threadId ?? createThreadId();
  const result = await pinGenerationApp.invoke(initialState, {
    configurable: {
      thread_id: resolvedThreadId,
    },
  });

  const interrupted = isInterrupted(result);
  const interruptPayload = interrupted ? result[INTERRUPT][0]?.value : null;

  return {
    state: result as AgentState,
    interrupted,
    interruptPayload,
    threadId: resolvedThreadId,
    checkpoint: pinGenerationCheckpointInfo,
  };
}

export async function resumePinGenerationGraph(
  threadId: string,
  resumePayload: ApprovalResumePayload,
): Promise<RunPinGenerationGraphResult> {
  const result = await pinGenerationApp.invoke(
    new Command({
      resume: resumePayload,
    }),
    {
      configurable: {
        thread_id: threadId,
      },
    },
  );

  const interrupted = isInterrupted(result);
  const interruptPayload = interrupted ? result[INTERRUPT][0]?.value : null;

  return {
    state: result as AgentState,
    interrupted,
    interruptPayload,
    threadId,
    checkpoint: pinGenerationCheckpointInfo,
  };
}
