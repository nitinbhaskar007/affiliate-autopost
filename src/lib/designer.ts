import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { chromium, type Page } from "playwright";
import {
  PIN_IMAGE_HEIGHT,
  PIN_IMAGE_WIDTH,
  type PinTemplateName,
} from "@/config/constants";
import { getEnv } from "@/config/env";
import { hasValidHttpUrl } from "@/lib/amazon-rss";
import { AppError } from "@/lib/errors";

export interface RenderPinInput {
  templateName: PinTemplateName;
  pinTitle: string;
  pinDescription: string;
  productTitle: string;
  productPrice: string | null;
  productImageUrl: string;
  trendLabel: string;
}

export interface RenderPinOutput {
  templateName: PinTemplateName;
  imagePath: string;
  relativeImagePath: string;
  width: number;
  height: number;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeUrl(value: string): string {
  if (!hasValidHttpUrl(value)) {
    throw new AppError("Pin rendering requires a valid product image URL.");
  }

  return value;
}

function templateFilePath(templateName: PinTemplateName): string {
  return path.resolve(process.cwd(), "templates", `${templateName}.html`);
}

function toOutputFileName(): string {
  const timestamp = new Date().toISOString().replace(/[-:.TZ]/g, "");
  const randomToken = Math.random().toString(36).slice(2, 8);
  return `pin-${timestamp}-${randomToken}.png`;
}

async function loadTemplate(templateName: PinTemplateName): Promise<string> {
  const fullPath = templateFilePath(templateName);

  try {
    return await readFile(fullPath, "utf8");
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Unknown template error.";
    throw new AppError(`Unable to load template "${templateName}". ${reason}`);
  }
}

function fillTemplate(templateHtml: string, input: RenderPinInput): string {
  const replacements: Record<string, string> = {
    "{{PIN_TITLE}}": escapeHtml(input.pinTitle),
    "{{PIN_DESCRIPTION}}": escapeHtml(input.pinDescription),
    "{{PRODUCT_TITLE}}": escapeHtml(input.productTitle),
    "{{PRODUCT_PRICE}}": escapeHtml(
      input.productPrice ?? "Tap to view latest price",
    ),
    "{{PRODUCT_IMAGE_URL}}": safeUrl(input.productImageUrl),
    "{{TREND_LABEL}}": escapeHtml(input.trendLabel),
  };

  return Object.entries(replacements).reduce(
    (content, [token, value]) => content.replaceAll(token, value),
    templateHtml,
  );
}

async function waitForImages(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const images = Array.from(document.images);

    await Promise.all(
      images.map(async (image) => {
        if (image.complete) {
          return;
        }

        await new Promise<void>((resolve) => {
          const onComplete = () => resolve();
          image.addEventListener("load", onComplete, { once: true });
          image.addEventListener("error", onComplete, { once: true });
        });
      }),
    );
  });
}

export async function renderPinImage(
  input: RenderPinInput,
): Promise<RenderPinOutput> {
  const env = getEnv();
  const outputDir = path.resolve(process.cwd(), env.PIN_IMAGE_OUTPUT_DIR);
  const fileName = toOutputFileName();
  const absoluteOutputPath = path.resolve(outputDir, fileName);
  const relativeImagePath = path
    .join(env.PIN_IMAGE_OUTPUT_DIR, fileName)
    .replaceAll("\\", "/");

  await mkdir(outputDir, { recursive: true });

  const templateHtml = await loadTemplate(input.templateName);
  const finalHtml = fillTemplate(templateHtml, input);
  const browser = await chromium.launch({ headless: true });

  try {
    const page = await browser.newPage({
      viewport: {
        width: PIN_IMAGE_WIDTH,
        height: PIN_IMAGE_HEIGHT,
      },
    });

    await page.setContent(finalHtml, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(200);
    await waitForImages(page);
    await page.waitForTimeout(200);

    await page.screenshot({
      path: absoluteOutputPath,
      type: "png",
    });
  } finally {
    await browser.close();
  }

  return {
    templateName: input.templateName,
    imagePath: absoluteOutputPath,
    relativeImagePath,
    width: PIN_IMAGE_WIDTH,
    height: PIN_IMAGE_HEIGHT,
  };
}
