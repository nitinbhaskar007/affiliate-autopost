import { PIN_TEMPLATE_NAMES, type PinTemplateName } from "@/config/constants";

export function isPinTemplateName(value: string): value is PinTemplateName {
  return (PIN_TEMPLATE_NAMES as readonly string[]).includes(value);
}

export function pickNextTemplate(
  previousTemplateName?: string | null,
): PinTemplateName {
  const options = PIN_TEMPLATE_NAMES.filter(
    (templateName) => templateName !== previousTemplateName,
  );

  const candidatePool =
    options.length > 0 ? options : [...PIN_TEMPLATE_NAMES];

  const randomIndex = Math.floor(Math.random() * candidatePool.length);
  return candidatePool[randomIndex];
}
