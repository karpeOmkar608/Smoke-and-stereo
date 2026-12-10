import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const sources = process.argv.slice(2);
if (sources.length === 0) {
  console.error('Usage: npm run images:prepare -- <photo> [<photo> ...]');
  process.exit(1);
}

const directory = fileURLToPath(
  new URL('../cloudflare/product-images/assets/product-images/v1/', import.meta.url),
);

for (const source of sources) {
  const input = sharp(resolve(source));
  const metadata = await input.metadata();
  if ((metadata.pages ?? 1) > 1) throw new Error(`Use a still photo: ${source}`);

  function render(width) {
    return input
      .clone()
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
  }

  const largest = await render(1200);
  const smallerWidths = [320, 640].filter((width) => width < largest.info.width);
  const versions = [...(await Promise.all(smallerWidths.map(render))), largest];
  const hash = createHash('sha256');
  for (const { data, info } of versions) hash.update(`${info.width}:${data.length}:`).update(data);
  const version = hash.digest('hex');
  const output = resolve(directory, version);
  await mkdir(output, { recursive: true });
  await Promise.all(
    versions.map(({ data, info }) => writeFile(resolve(output, `${info.width}.webp`), data)),
  );
  console.log(`${source} -> /product-images/v1/${version}/${largest.info.width}.webp`);
}
