// Regenerates raster app icons from the logo SVGs in public/brand/ (run after changing the logo):
//   npm run brand:icons
// Small logo (for 48 px and below): favicon.ico (16/32/48) and the 72 px email icon (shown at 36 px).
// Large logo: the 180 px Apple touch icon. app/icon.svg is a copy of the small logo.
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const small = readFileSync("public/brand/documax-icon-small.svg", "utf8");
const large = readFileSync("public/brand/documax-icon.svg", "utf8");

const browser = await chromium.launch();
const page = await browser.newPage();
async function png(svg, size) {
  await page.setViewportSize({ width: size, height: size });
  const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  await page.setContent(
    `<html><body style="margin:0;background:transparent"><img src="${src}" width="${size}" height="${size}" style="display:block"></body></html>`,
  );
  await page.locator("img").evaluate((img) => img.decode());
  return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}

/** ICO container with PNG-encoded entries (supported by every current browser and OS). */
function ico(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, i) => {
    const e = 6 + 16 * i;
    header.writeUInt8(size >= 256 ? 0 : size, e);
    header.writeUInt8(size >= 256 ? 0 : size, e + 1);
    header.writeUInt8(0, e + 2);
    header.writeUInt8(0, e + 3);
    header.writeUInt16LE(1, e + 4);
    header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(data.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map((i) => i.data)]);
}

try {
  const favicon = [];
  for (const size of [16, 32, 48]) favicon.push({ size, data: await png(small, size) });
  writeFileSync("app/favicon.ico", ico(favicon));
  writeFileSync("app/apple-icon.png", await png(large, 180));
  writeFileSync("public/brand/documax-icon-small-72.png", await png(small, 72));
  copyFileSync("public/brand/documax-icon-small.svg", "app/icon.svg");
  console.log(
    "wrote app/favicon.ico, app/apple-icon.png, app/icon.svg, public/brand/documax-icon-small-72.png",
  );
} finally {
  await browser.close();
}
