import Image from "next/image";

interface PinPreviewProduct {
  title: string;
  category: string;
  rating: number | null;
  priceText: string | null;
}

export interface PinPreviewProps {
  pinId: string;
  title: string;
  description: string;
  boardId: string;
  status: "PENDING_APPROVAL" | "APPROVED" | "REJECTED" | "PUBLISHED" | "FAILED";
  targetTrend: string | null;
  templateName: string | null;
  product: PinPreviewProduct | null;
}

function toFriendlyStatus(status: PinPreviewProps["status"]): string {
  return status.toLowerCase().replaceAll("_", " ");
}

export function PinPreview(props: PinPreviewProps) {
  return (
    <aside className="w-full max-w-xs rounded-2xl border border-black/10 bg-white p-3 shadow-sm">
      <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-[#f7f3ec]">
        <Image
          src={`/api/pins/${props.pinId}/image`}
          alt={props.title}
          fill
          unoptimized
          sizes="(max-width: 1024px) 100vw, 320px"
          className="object-cover"
        />
        <div className="absolute left-2 top-2 rounded-full bg-black/70 px-2 py-1 text-[10px] uppercase tracking-[0.16em] text-white">
          {toFriendlyStatus(props.status)}
        </div>
      </div>

      <div className="mt-3">
        <p className="text-[11px] uppercase tracking-[0.16em] text-moss">
          Board {props.boardId}
        </p>
        <h4 className="mt-2 font-display text-lg leading-6">
          {props.title}
        </h4>
        <p className="mt-2 max-h-20 overflow-hidden text-sm leading-6 text-black/70">
          {props.description}
        </p>
      </div>

      <div className="mt-3 space-y-1 text-xs text-black/60">
        <p>Trend: {props.targetTrend ?? "n/a"}</p>
        <p>Template: {props.templateName ?? "n/a"}</p>
        {props.product ? (
          <p>
            Product: {props.product.category}
            {props.product.rating ? ` • ${props.product.rating.toFixed(1)}★` : ""}
          </p>
        ) : null}
      </div>
    </aside>
  );
}
