// Export website and email assets from the native-resolution approved artwork.
import sharp from 'sharp';
import {copyFile, mkdir, stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const file = relative => fileURLToPath(new URL(relative, import.meta.url));
const source = file('../assets/brand/myparkshare-logo-master.png');
const master = file('../public/brand/myparkshare-logo-hd.webp');
await mkdir(file('../public/brand/'), {recursive: true});
await sharp(source).webp({quality: 90, alphaQuality: 100, effort: 6}).toFile(master);
await copyFile(master, file('../public/brand/parkshare-william-parker-logo.webp'));

// Retain the existing small URLs for older clients and email compatibility.
for (const width of [480, 960]) {
  const target = file(`../public/brand/parkshare-footer-${width}.webp`);
  for (const quality of [80, 76, 72, 68, 64]) {
    await sharp(source).resize({width, withoutEnlargement: true})
      .webp({quality, alphaQuality: 100, effort: 6}).toFile(target);
    if ((await stat(target)).size < 50_000) break;
  }
}

await sharp(source).png({compressionLevel: 9, effort: 7})
  .toFile(file('../public/website-logo.png'));
const metadata = await sharp(master).metadata();
console.log(`Created native-resolution MyParkShare logo: ${metadata.width} × ${metadata.height}`);
