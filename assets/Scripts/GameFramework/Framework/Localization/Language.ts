/** Lowercase tag with '-' separators. Keeps the region so zh-TW can fall back to zh. */
export function normalizeLanguage(language: string): string {
    return language.trim().toLowerCase().replace(/_/g, '-') || 'en';
}

/** Exact tag first, then its base language. */
export function languageVariants(language: string): string[] {
    const normalized = normalizeLanguage(language);
    const base = normalized.split('-')[0];
    return base === normalized ? [normalized] : [normalized, base];
}
