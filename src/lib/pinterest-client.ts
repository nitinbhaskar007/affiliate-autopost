import { getEnv } from "@/config/env";
import { PINTEREST_BASE_URL } from "@/config/constants";
import { ConfigurationError, PinterestApiError } from "@/lib/errors";

type ImageUrlPinRequest = {
  title: string;
  description: string;
  affiliateLink: string;
  boardId: string;
  imageUrl: string;
  imageBase64?: never;
  imageMimeType?: never;
  altText?: string;
};

type ImageBase64PinRequest = {
  title: string;
  description: string;
  affiliateLink: string;
  boardId: string;
  imageBase64: string;
  imageMimeType: "image/png" | "image/jpeg" | "image/webp";
  imageUrl?: never;
  altText?: string;
};

export type PinRequest = ImageUrlPinRequest | ImageBase64PinRequest;

export interface PinResponse {
  id: string;
  title?: string;
  description?: string;
  link?: string;
  board_id?: string;
  created_at?: string;
}

interface PinterestPinPayload {
  title: string;
  description: string;
  link: string;
  board_id: string;
  alt_text?: string;
  media_source:
    | {
        source_type: "image_url";
        url: string;
      }
    | {
        source_type: "image_base64";
        content_type: "image/png" | "image/jpeg" | "image/webp";
        data: string;
  };
}

function buildHeaders(accessToken: string): HeadersInit {
  return {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };
}

function hasBase64Media(payload: PinRequest): payload is ImageBase64PinRequest {
  return (
    typeof (payload as ImageBase64PinRequest).imageBase64 === "string" &&
    typeof (payload as ImageBase64PinRequest).imageMimeType === "string"
  );
}

export async function createPin(payload: PinRequest): Promise<PinResponse> {
  const env = getEnv();

  if (env.PINTEREST_BOARD_IDS.length === 0) {
    throw new ConfigurationError(
      "PINTEREST_BOARD_IDS must include at least one board ID.",
    );
  }

  const mediaSource = hasBase64Media(payload)
    ? {
        source_type: "image_base64" as const,
        content_type: payload.imageMimeType,
        data: payload.imageBase64,
      }
    : payload.imageUrl
      ? {
          source_type: "image_url" as const,
          url: payload.imageUrl,
        }
      : null;

  if (!mediaSource) {
    throw new ConfigurationError(
      "Pin media is required: provide imageUrl or imageBase64 + imageMimeType.",
    );
  }

  const body: PinterestPinPayload = {
    title: payload.title,
    description: payload.description,
    link: payload.affiliateLink,
    board_id: payload.boardId,
    alt_text: payload.altText,
    media_source: mediaSource,
  };

  const response = await fetch(`${PINTEREST_BASE_URL}/pins`, {
    method: "POST",
    headers: buildHeaders(env.PINTEREST_ACCESS_TOKEN),
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new PinterestApiError(response.status, await response.text());
  }

  return (await response.json()) as PinResponse;
}
