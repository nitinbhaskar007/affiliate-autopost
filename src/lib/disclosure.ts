const DISCLOSURE_TAGS = "#ad #commissionsearned #affiliate";

export function injectDisclosure(description: string): string {
  const normalized = description.toLowerCase();

  if (
    normalized.includes("#ad") ||
    normalized.includes("#commissionsearned")
  ) {
    return description.trim();
  }

  return `${description.trimEnd()} ${DISCLOSURE_TAGS}`;
}

