export function parseNavigationLinks(value: string) {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [rawLabel, rawHref, ...rest] = line.split('|');
      const label = rawLabel.trim();
      const href = rawHref?.trim() ?? '';
      if (
        !label ||
        label.length > 40 ||
        !href ||
        href.length > 300 ||
        rest.length ||
        /[\\\s]/.test(href)
      )
        throw new Error('Use one label and URL separated by | on each line.');
      if (href.startsWith('/') && !href.startsWith('//')) return [label, href] as const;
      const url = new URL(href);
      if (url.protocol !== 'https:' || url.username || url.password)
        throw new Error('Use a relative path or HTTPS URL.');
      return [label, href] as const;
    });
}
export function safeNavigationLinks(value?: string) {
  try {
    return parseNavigationLinks(value ?? '');
  } catch {
    return [];
  }
}
