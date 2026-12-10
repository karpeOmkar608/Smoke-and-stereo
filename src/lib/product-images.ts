const imagePath = /^(\/product-images\/v1\/[a-f0-9]{64}\/)([1-9]\d{0,3})\.webp$/;

export function productImageProps(src: string, sizes: string) {
  const url = URL.canParse(src) ? new URL(src) : undefined;
  if (!url || url.protocol !== 'https:' || url.search || url.hash) return { src };
  const match = imagePath.exec(url.pathname);
  if (!match) return { src };

  const largest = Number(match[2]);
  if (largest > 1200) return { src };
  const widths = [...[320, 640].filter((width) => width < largest), largest];
  if (widths.length === 1) return { src };

  const candidates = widths.map((width) => `${url.origin}${match[1]}${width}.webp ${width}w`);
  return { src, srcSet: candidates.join(', '), sizes };
}
