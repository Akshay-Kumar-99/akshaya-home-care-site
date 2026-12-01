// End-to-end checks for the landing page (Playwright, Chromium).
// Usage: node tests/check.mjs [baseUrl]      default: http://localhost:8080/
// Screenshots go to tests/screenshots/<label>/. Exit code 1 if any check fails.
import { chromium } from 'playwright';
import { mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const BASE = (process.argv[2] || 'http://localhost:8080/').replace(/\/?$/, '/');
const LABEL = new URL(BASE).hostname.replace(/[^a-z0-9.-]/gi, '_');
const OUT = fileURLToPath(new URL(`./screenshots/${LABEL}/`, import.meta.url));

// Expected values: keep in sync with the business details in site/index.html
const TEL = 'tel:+919841459657';
const WA = 'https://wa.me/919841459657';
const GENERAL = 'Hi, I need a technician for my fridge / washing machine.';
const INTRO = 'Hi Akshaya Home Care, I would like to book a service visit.';

const VIEWPORTS = [
  { w: 320, h: 568, mobile: true }, { w: 360, h: 640, mobile: true }, { w: 375, h: 667, mobile: true },
  { w: 390, h: 844, mobile: true }, { w: 412, h: 915, mobile: true },
  { w: 768, h: 1024, mobile: false }, { w: 1280, h: 800, mobile: false },
];

let failures = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};
const wait = (page, ms) => page.waitForTimeout(ms);

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();

async function open(vp, opts = {}) {
  const context = await browser.newContext({
    viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 2,
    isMobile: vp.mobile, hasTouch: vp.mobile, ...opts,
  });
  const page = await context.newPage();
  const errors = [], requests = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => requests.push(r.url()));
  // Never actually leave the page during tests
  await page.route(/wa\.me|google\.com\/maps/, (r) => r.abort());
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  return { context, page, errors, requests };
}

// Collects every visible tap target and checks size and spacing
const tapTargetReport = () => {
  const sel = 'a[href], button, summary, input:not([type="radio"]), textarea, .segment span';
  const els = [...document.querySelectorAll(sel)].filter((el) => {
    if (el.classList.contains('skip')) return false;
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !el.closest('[hidden]');
  });
  const rects = els.map((el) => ({ el, r: el.getBoundingClientRect(), name: (el.textContent.trim() || el.getAttribute('aria-label') || el.id || el.tagName).slice(0, 30) }));
  const small = rects.filter(({ r }) => r.width < 47.5 || r.height < 47.5).map((x) => `${x.name} ${Math.round(x.r.width)}x${Math.round(x.r.height)}`);
  const close = [];
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
    const a = rects[i], b = rects[j];
    if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const dx = Math.max(b.r.left - a.r.right, a.r.left - b.r.right), dy = Math.max(b.r.top - a.r.bottom, a.r.top - b.r.bottom);
    const gap = Math.max(dx, dy);
    if (gap < 7.5) close.push(`${a.name} / ${b.name}: ${gap.toFixed(1)}px`);
  }
  return { count: rects.length, small, close };
};

const smallTextReport = () => {
  const bad = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const t = walker.currentNode; if (!t.textContent.trim()) continue;
    const el = t.parentElement; if (el.closest('svg, script, style, .skip')) continue;
    const r = el.getBoundingClientRect(); if (!r.width) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs < 14) bad.add(`${t.textContent.trim().slice(0, 24)}: ${fs}px`);
  }
  return [...bad];
};

const linkReport = () => [...document.querySelectorAll('a[href^="tel:"], a[href*="wa.me"]')].map((a) => ({ id: a.id, cls: a.className, href: a.getAttribute('href') }));

for (const vp of VIEWPORTS) {
  const tag = `${vp.w}x${vp.h}`;
  console.log(`\n=== ${tag} ${vp.mobile ? '(mobile)' : '(desktop)'} ===`);
  const { context, page, errors, requests } = await open(vp);

  await page.screenshot({ path: `${OUT}${tag}-fold.png`, animations: 'disabled' });

  const dims = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
  check('no horizontal scroll', dims.sw <= dims.iw, `scrollWidth ${dims.sw}, innerWidth ${dims.iw}`);

  const thirdParty = requests.filter((u) => !u.startsWith('data:') && new URL(u).origin !== new URL(BASE).origin);
  check('no third-party requests at load', thirdParty.length === 0, thirdParty.join(', '));

  const small = await page.evaluate(smallTextReport);
  check('no text smaller than 14px', small.length === 0, small.join('; '));

  const links = await page.evaluate(linkReport);
  const tels = links.filter((l) => l.href.startsWith('tel:'));
  const was = links.filter((l) => l.href.includes('wa.me'));
  check(`all ${tels.length} tel: links use ${TEL}`, tels.length >= 4 && tels.every((l) => l.href === TEL));
  check(`all ${was.length} wa.me links use ${WA}`, was.length >= 5 && was.every((l) => l.href.startsWith(`${WA}?text=`)));
  const general = was.filter((l) => l.id !== 'wa-send');
  check('general WhatsApp links carry the prefilled text', general.every((l) => new URL(l.href).searchParams.get('text') === GENERAL));

  const logo = await page.evaluate(() => { const i = document.querySelector('.brand-logo'); return i.complete && i.naturalWidth > 0; });
  check('header logo loads', logo);

  const headerH = await page.evaluate(() => document.querySelector('.site-header').getBoundingClientRect().height);
  check(`header height ${vp.mobile ? 56 : 64}px`, headerH === (vp.mobile ? 56 : 64), `${headerH}px`);

  if (vp.mobile) {
    const fold = await page.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      const [wa, call] = document.querySelectorAll('#hero-ctas a');
      return { h1: r('h1').bottom, trust: r('.trust').bottom, wa: wa.getBoundingClientRect().toJSON(), call: call.getBoundingClientRect().toJSON(), art: r('.hero-art svg').toJSON(), ih: innerHeight };
    });
    const inFold = (b) => b.top >= 56 && b.bottom <= fold.ih;
    check('headline, trust line and both hero buttons in first screen', fold.trust <= fold.ih && inFold(fold.wa) && inFold(fold.call),
      `WhatsApp bottom ${Math.round(fold.wa.bottom)}, Call bottom ${Math.round(fold.call.bottom)}, viewport ${fold.ih}`);
    check('illustration below the buttons', fold.art.top >= fold.call.bottom);
    check('illustration capped at 220px tall', fold.art.height <= 220.5, `${Math.round(fold.art.height)}px`);
    check('hero buttons stacked full width', Math.abs(fold.wa.width - fold.call.width) < 1 && fold.call.top > fold.wa.bottom);

    const closed = await page.evaluate(() => [...document.querySelectorAll('details.problems')].every((d) => !d.open));
    check('problem lists closed on mobile', closed);

    const brands = await page.evaluate(() => { const g = document.querySelector('.brand-grid'); return { cols: getComputedStyle(g).gridTemplateColumns.split(' ').length, fits: g.scrollWidth <= g.clientWidth }; });
    check('brands shown as a compact grid', brands.cols >= 3 && brands.fits, `${brands.cols} columns`);

    const barState = () => page.evaluate(() => {
      const b = document.getElementById('action-bar'), cs = getComputedStyle(b), r = b.getBoundingClientRect();
      return { vis: cs.visibility, top: r.top, bottom: r.bottom, h: r.height, ih: innerHeight, shown: cs.visibility === 'visible' && r.bottom <= innerHeight + 0.5 };
    });
    const atLoad = await barState();
    check('sticky bar hidden at load', atLoad.vis === 'hidden', atLoad.vis);

    await page.evaluate(() => { const r = document.getElementById('hero-ctas').getBoundingClientRect(); window.scrollTo({ top: scrollY + r.bottom, behavior: 'instant' }); });
    await wait(page, 450);
    const afterScroll = await barState();
    check('sticky bar visible after scrolling past hero buttons', afterScroll.shown, `visibility ${afterScroll.vis}, height ${Math.round(afterScroll.h)}`);
    check('sticky bar buttons 52-56px tall', await page.evaluate(() => [...document.querySelectorAll('.bar-btn')].every((b) => { const h = b.getBoundingClientRect().height; return h >= 52 && h <= 56; })));
    await page.screenshot({ path: `${OUT}${tag}-scrolled.png`, animations: 'disabled' });

    // Scrolling the send button into view must leave it above the bar
    await page.evaluate(() => document.getElementById('wa-send').scrollIntoView({ block: 'nearest', behavior: 'instant' }));
    await wait(page, 300);
    const sendVsBar = await page.evaluate(() => ({ send: document.getElementById('wa-send').getBoundingClientRect().bottom, bar: document.getElementById('action-bar').getBoundingClientRect().top }));
    check('bar does not cover the send button', sendVsBar.send <= sendVsBar.bar, `send bottom ${Math.round(sendVsBar.send)}, bar top ${Math.round(sendVsBar.bar)}`);

    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await wait(page, 300);
    const footVsBar = await page.evaluate(() => ({ foot: document.querySelector('.site-footer').getBoundingClientRect().bottom, bar: document.getElementById('action-bar').getBoundingClientRect().top }));
    check('bar does not cover the footer', footVsBar.foot <= footVsBar.bar + 0.5, `footer bottom ${Math.round(footVsBar.foot)}, bar top ${Math.round(footVsBar.bar)}`);
    await page.waitForFunction(() => { const i = document.querySelector('.footer-logo'); return i.complete && i.naturalWidth > 0; }, null, { timeout: 5000 }).then(() => check('footer logo loads', true), () => check('footer logo loads', false));
    await page.screenshot({ path: `${OUT}${tag}-bottom.png`, animations: 'disabled' });
  } else {
    const desk = await page.evaluate(() => ({
      bar: getComputedStyle(document.getElementById('action-bar')).display,
      float: getComputedStyle(document.querySelector('.wa-float')).display,
      open: [...document.querySelectorAll('details.problems')].every((d) => d.open),
    }));
    check('mobile bar hidden on desktop', desk.bar === 'none');
    check('floating WhatsApp button shown on desktop', desk.float !== 'none');
    check('problem lists open on desktop', desk.open);
  }

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await wait(page, 300);
  const taps = await page.evaluate(tapTargetReport);
  check(`tap targets at least 48x48 (${taps.count} checked)`, taps.small.length === 0, taps.small.join('; '));
  check('at least 8px between tap targets', taps.close.length === 0, taps.close.join('; '));

  // Form: message builder and validation
  if (vp.w === 360 || vp.w === 1280) {
    await page.locator('#f-name').fill('Ravi Kumar');
    await page.locator('.segment', { hasText: 'Washing machine' }).click();
    await page.locator('#f-problem').fill('Not spinning, shows error E4');
    await page.locator('#f-area').fill('Adyar');
    const href = await page.locator('#wa-send').getAttribute('href');
    const expected = `${INTRO}\nName: Ravi Kumar\nAppliance: Washing machine\nProblem: Not spinning, shows error E4\nArea: Adyar`;
    const text = new URL(href).searchParams.get('text');
    check('form builds the exact WhatsApp message', href.startsWith(`${WA}?text=`) && text === expected, JSON.stringify(text));

    // A valid tap must not be blocked (navigation is cancelled by the test, not by the page)
    const validClick = await page.evaluate(() => new Promise((res) => {
      const send = document.getElementById('wa-send');
      document.addEventListener('click', (e) => { res(!e.defaultPrevented); e.preventDefault(); }, { once: true });
      send.click();
    }));
    check('valid form lets the WhatsApp link open', validClick);

    await page.locator('#f-name').fill('');
    await page.locator('#f-problem').fill('');
    const urlBefore = page.url();
    await page.locator('#wa-send').click();
    await wait(page, 200);
    const v1 = await page.evaluate(() => ({ err: document.getElementById('form-error').textContent, active: document.activeElement.id, inv: document.getElementById('f-name').getAttribute('aria-invalid') }));
    check('empty form blocks navigation', page.url() === urlBefore);
    check('empty form shows the inline message', v1.err === 'Add your name and the problem, then tap Send on WhatsApp again.', v1.err);
    check('empty form focuses the name field', v1.active === 'f-name' && v1.inv === 'true', v1.active);
    await page.screenshot({ path: `${OUT}${tag}-form-error.png`, animations: 'disabled' });
    await page.locator('#f-name').fill('Ravi Kumar');
    await page.locator('#wa-send').click();
    await wait(page, 200);
    check('missing problem focuses the problem field', (await page.evaluate(() => document.activeElement.id)) === 'f-problem');
  }

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.screenshot({ path: `${OUT}${tag}-full.png`, fullPage: true, animations: 'disabled' });
  check('no console errors', errors.length === 0, errors.join(' | '));
  await context.close();
}

// JavaScript disabled: every CTA must still work as a plain link
console.log('\n=== 360x640 with JavaScript disabled ===');
{
  const { context, page } = await open({ w: 360, h: 640, mobile: true }, { javaScriptEnabled: false });
  const links = await page.evaluate(linkReport);
  check('tel: links present and correct without JS', links.filter((l) => l.href.startsWith('tel:')).every((l) => l.href === TEL));
  const was = links.filter((l) => l.href.includes('wa.me'));
  check('wa.me links present and correct without JS', was.length >= 5 && was.every((l) => l.href.startsWith(`${WA}?text=`)));
  check('booking link falls back to a plain WhatsApp message', new URL(was.find((l) => l.id === 'wa-send').href).searchParams.get('text') === INTRO);
  const st = await page.evaluate(() => ({ bar: getComputedStyle(document.getElementById('action-bar')).visibility, btns: [...document.querySelectorAll('#hero-ctas a')].every((a) => a.getBoundingClientRect().bottom <= innerHeight) }));
  check('hero buttons visible without JS', st.btns);
  check('call/WhatsApp bar shown without JS', st.bar === 'visible');
  await page.screenshot({ path: `${OUT}360x640-nojs-fold.png` });
  await context.close();
}

await browser.close();
console.log(`\n${failures === 0 ? 'All checks passed' : `${failures} check(s) failed`}. Screenshots: ${OUT}`);
process.exit(failures ? 1 : 0);
