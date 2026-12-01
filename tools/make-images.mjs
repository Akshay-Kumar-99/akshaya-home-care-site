// Builds every image the site needs from two sources:
//   brand/logo-original.png  (the business logo: black script and gold rings on white)
//   the hero illustration inside site/index.html
// Outputs (all in site/):
//   logo-104.webp, logo-160.webp   header logo on white, for 2x and 3x screens (cropped to 3:2)
//   logo-160.webp, logo-288.webp   also the footer logo (blended into the cream footer with CSS); logo-288 is the
//                                  full-size logo in the search results data
//   favicon.png (96x96), apple-touch-icon.png (180x180)   the logo on white
//   og-image.png (1200x630)        link preview for WhatsApp, Facebook, etc. (cream, like the hero)
// Usage: node tools/make-images.mjs
import { chromium } from 'playwright';
import { readFile, writeFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const INK = '#15120e';
const root = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const site = (p) => root(`site/${p}`);
const html = await readFile(site('index.html'), 'utf8');
const art = html.match(/<figure class="hero-art">\s*([\s\S]*?)\s*<\/figure>/)[1]
  .replace(/role="img" aria-labelledby="art-title"/, 'aria-hidden="true"')
  .replace(/<title[\s\S]*?<\/title>/, '');
const b64 = async (p) => (await readFile(p)).toString('base64');
const fonts = `@font-face{font-family:Fraunces;font-weight:600;src:url(data:font/woff2;base64,${await b64(site('fonts/fraunces-600.woff2'))}) format("woff2")}
@font-face{font-family:"DM Sans";font-weight:400;src:url(data:font/woff2;base64,${await b64(site('fonts/dm-sans-400.woff2'))}) format("woff2")}
@font-face{font-family:"DM Sans";font-weight:600;src:url(data:font/woff2;base64,${await b64(site('fonts/dm-sans-600.woff2'))}) format("woff2")}`;
const logoSrc = `data:image/png;base64,${await b64(root('brand/logo-original.png'))}`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });

// 1. Crop the logo to its artwork (3:2, small margin) and export every variant
await page.setContent(`<img id="logo" src="${logoSrc}">`, { waitUntil: 'load' });
const out = await page.evaluate(() => {
  const img = document.getElementById('logo');
  const W = img.naturalWidth, H = img.naturalHeight;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const cx = c.getContext('2d'); cx.drawImage(img, 0, 0);
  const px = cx.getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    if (255 * 3 - (px[i] + px[i + 1] + px[i + 2]) > 72) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  }
  const pad = 10, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  let cw = Math.max(x1 - x0 + 2 * pad, (y1 - y0 + 2 * pad) * 1.5);
  cw = Math.ceil(cw / 3) * 3; const ch = cw / 1.5;
  const sx = Math.round(Math.min(Math.max(mx - cw / 2, 0), W - cw)), sy = Math.round(Math.min(Math.max(my - ch / 2, 0), H - ch));

  // Transparent variants: white paper -> transparent, gold keeps its colour, black script -> the given colour
  const variant = (script) => {
    const vc = document.createElement('canvas'); vc.width = cw; vc.height = ch;
    const vg = vc.getContext('2d'); vg.drawImage(img, sx, sy, cw, ch, 0, 0, cw, ch);
    const d = vg.getImageData(0, 0, cw, ch), p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      const r = p[i], g = p[i + 1], b = p[i + 2], mxc = Math.max(r, g, b), mnc = Math.min(r, g, b);
      const goldness = (mxc - mnc) / 255;
      if (goldness >= 0.12 && mxc > 120) {
        p[i + 3] = Math.round(Math.min(1, goldness / 0.3) * 255);
      } else {
        [p[i], p[i + 1], p[i + 2]] = script;
        p[i + 3] = Math.round((1 - mxc / 255) * 255);
      }
    }
    vg.putImageData(d, 0, 0);
    return vc;
  };
  const dc = variant([0x15, 0x12, 0x0e]); // ink script on transparent, for the cream link preview

  const draw = (w, h, type, q, opts = {}) => {
    const k = document.createElement('canvas'); k.width = w; k.height = h;
    const g = k.getContext('2d');
    if (opts.bg !== null) { g.fillStyle = opts.bg || '#fff'; g.fillRect(0, 0, w, h); }
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    const src = opts.dark ? [dc, 0, 0, cw, ch] : [img, sx, sy, cw, ch];
    if (opts.fit) { // letterbox the 3:2 crop into a square icon
      const iw = w - 2 * opts.fit, ih = iw / 1.5;
      g.drawImage(...src, opts.fit, (h - ih) / 2, iw, ih);
    } else g.drawImage(...src, 0, 0, w, h);
    return k.toDataURL(type, q);
  };
  return {
    crop: { sx, sy, cw, ch, bbox: [x0, y0, x1, y1] },
    lg: draw(cw, ch, 'image/webp', 0.88), sm: draw(240, 160, 'image/webp', 0.9), xs: draw(156, 104, 'image/webp', 0.9),
    darkPng: draw(cw, ch, 'image/png', 1, { dark: true, bg: null }),
    favicon: draw(96, 96, 'image/png', 1, { bg: '#fff', fit: 3 }),
    touch: draw(180, 180, 'image/png', 1, { bg: '#fff', fit: 10 }),
  };
});
const save = (name, dataUrl) => writeFile(site(name), Buffer.from(dataUrl.split(',')[1], 'base64'));
await save(`logo-${out.crop.ch}.webp`, out.lg);
await save('logo-160.webp', out.sm);
await save('logo-104.webp', out.xs);
await save('favicon.png', out.favicon);
await save('apple-touch-icon.png', out.touch);
console.log('logo crop', out.crop);

// 2. Link preview image
const og = `<!doctype html><html><head><style>${fonts}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;background:#faf6ee;color:${INK};font-family:"DM Sans",sans-serif;display:flex;align-items:center;gap:48px;padding:0 64px 0 80px;overflow:hidden}
.text{flex:1}
.logo{width:246px;height:164px;display:block;margin-left:-14px}
h1{font-family:Fraunces,serif;font-weight:600;font-size:64px;line-height:1.05;letter-spacing:-.015em;margin-top:18px}
.rule{width:56px;height:2px;background:#c9a35f;margin-top:24px}
p{font-size:29px;line-height:1.35;margin-top:22px;color:#5c5446}
.art{width:520px;flex:none}
.art svg{width:100%;height:auto;display:block}
</style></head><body>
<div class="text"><img class="logo" src="${out.darkPng}" alt=""><h1>Akshaya Home Care</h1><div class="rule"></div><p>Fridge &amp; washing machine repair, Thiruvanmiyur</p></div>
<div class="art">${art}</div>
</body></html>`;
await page.setContent(og, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.addStyleTag({ content: '.swirl{animation:none!important}' });
await page.screenshot({ path: site('og-image.png') });
await browser.close();

for (const f of [`logo-${out.crop.ch}.webp`, 'logo-160.webp', 'logo-104.webp', 'favicon.png', 'apple-touch-icon.png', 'og-image.png']) console.log(f.padEnd(22), (await stat(site(f))).size, 'bytes');
