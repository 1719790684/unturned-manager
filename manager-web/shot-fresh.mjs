import { chromium } from 'playwright';
const TOKEN = process.env.TOKEN;
const BASE = 'http://192.168.5.27:3020';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
await page.addInitScript((t) => localStorage.setItem('refreshToken', t), TOKEN);
// 拦截字体请求避免截图卡在 fonts.ready
await page.route('**/*.{woff,woff2,ttf,otf,eot}', r => r.abort());

await page.goto(BASE+'/', { waitUntil:'domcontentloaded' });
await page.waitForTimeout(4000);
console.log('登录后顶栏:', await page.locator('.panel-mobile-header').count());

// 用 SPA 导航（点击侧栏链接），避免重新加载导致 token 失效
async function openDrawerAndNavigate(label, name) {
  await page.locator('[aria-label="打开导航菜单"]').click();
  await page.waitForTimeout(400);
  await page.getByRole('link', { name: new RegExp(label) }).first().click();
  await page.waitForTimeout(2500);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log(name, '溢出:', overflow, 'URL:', new URL(page.url()).pathname);
  await page.screenshot({ path:`C:/Users/zhoubai/WorkBuddy/2026-11-21-13-47-53/real-${name}.png`, timeout:20000 }).catch(e=>console.log('截图失败',e.message.slice(0,60)));
}
await page.screenshot({ path:'C:/Users/zhoubai/WorkBuddy/2026-11-21-13-47-53/fresh-dashboard-2.png', timeout:20000 }).catch(e=>console.log('截图失败dash',e.message.slice(0,60)));
await openDrawerAndNavigate('配置','config');
await openDrawerAndNavigate('系统设置','settings');
await openDrawerAndNavigate('玩家','players');
await browser.close();
