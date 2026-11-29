import { chromium } from 'playwright';
const TOKEN = process.env.TOKEN;
const BASE = 'http://192.168.5.27:3020';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, ignoreHTTPSErrors:true });
const page = await ctx.newPage();
await page.addInitScript((t) => localStorage.setItem('refreshToken', t), TOKEN);

const pages = [
  { path:'/', name:'dashboard' },
  { path:'/config/commands', name:'config' },
  { path:'/settings', name:'settings' },
  { path:'/players', name:'players' },
];
for (const pg of pages) {
  await page.goto(BASE+pg.path, { waitUntil:'domcontentloaded' });
  await page.waitForTimeout(3500);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const hasHeader = await page.locator('.panel-mobile-header').count();
  const bodyText = (await page.locator('body').innerText()).slice(0,80).replace(/\n/g,'|');
  console.log(pg.name, '溢出:',overflow,'顶栏:',hasHeader, '内容:',bodyText);
  await page.screenshot({ path:`C:/Users/zhoubai/WorkBuddy/2026-11-21-13-47-53/real-${pg.name}.png`, animations:'disabled', timeout:15000 }).catch(e=>console.log('截图失败',pg.name,e.message.slice(0,50)));
}
await browser.close();
