import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { hasValidHttpUrl } from "@/lib/amazon-rss";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

type Params = {
  params: {
    pinId: string;
  };
};

function inferMimeType(filePath: string): string {
  const extension = path.extname(filePath).toLowerCase();

  if (extension === ".jpg" || extension === ".jpeg") {
    return "image/jpeg";
  }

  if (extension === ".webp") {
    return "image/webp";
  }

  return "image/png";
}

function resolveSafeLocalPath(imagePath: string): string | null {
  const repoRoot = path.resolve(process.cwd());
  const absolutePath = path.isAbsolute(imagePath)
    ? imagePath
    : path.resolve(repoRoot, imagePath);
  const relativePath = path.relative(repoRoot, absolutePath);

  if (relativePath.startsWith("..") || path.isAbsolute(relativePath)) {
    return null;
  }

  return absolutePath;
}

export async function GET(_: Request, { params }: Params) {
  const pin = await prisma.pin.findUnique({
    where: {
      id: params.pinId,
    },
    select: {
      imagePath: true,
      product: {
        select: {
          imageUrl: true,
        },
      },
    },
  });

  if (!pin) {
    return NextResponse.json(
      {
        ok: false,
        error: "Pin not found.",
      },
      { status: 404 },
    );
  }

  if (pin.imagePath && hasValidHttpUrl(pin.imagePath)) {
    return NextResponse.redirect(pin.imagePath);
  }

  if (pin.imagePath) {
    const safePath = resolveSafeLocalPath(pin.imagePath);
    if (safePath) {
      try {
        const fileBuffer = await readFile(safePath);
        return new NextResponse(fileBuffer, {
          status: 200,
          headers: {
            "Content-Type": inferMimeType(safePath),
            "Cache-Control": "public, max-age=120",
          },
        });
      } catch {
        // Fall back to product image if local image cannot be read.
      }
    }
  }

  const fallbackImageUrl = pin.product?.imageUrl ?? null;
  if (hasValidHttpUrl(fallbackImageUrl)) {
    return NextResponse.redirect(fallbackImageUrl);
  }

  return NextResponse.json(
    {
      ok: false,
      error: "No preview image available for this pin.",
    },
    { status: 404 },
  );
}
