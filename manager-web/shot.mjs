import { chromium } from 'playwright';

function makeJwt(payload) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${b64({alg:'HS256',typ:'JWT'})}.${b64(payload)}.mock`;
}
const now = Math.floor(Date.now()/1000);
const refresh = makeJwt({userId:1,username:'admin',role:'admin',tokenType:'refresh',jti:'test-jti',exp:now+3600});
const access = makeJwt({userId:1,username:'admin',role:'admin',tokenType:'access',exp:now+3600});

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('PAGEERROR:', e.message));
page.on('console', m => { if(m.type()==='error') console.log('CONSOLE:', m.text().slice(0,200)); });

await page.addInitScript((refreshToken) => {
  localStorage.setItem('refreshToken', refreshToken);
}, refresh);

await page.route('**/fonts.googleapis.com/**', r => r.fulfill({status:200, contentType:'text/css', body:''}));
await page.route('**/fonts.gstatic.com/**', r => r.abort());

const servers = [{id:'zhoubaiTest001',name:'测试服务器',state:'STOPPED',gamePort:27015}];
await page.route('**/api/**', async route => {
  const url = new URL(route.request().url());
  const p = url.pathname;
  let data = {};
  if (p.includes('/auth/refresh')) data = { data: { accessToken: access, refreshToken: refresh } };
  else if (p.includes('/auth/logout')) data = { data: {} };
  else if (p.endsWith('/servers') || p.includes('/servers?')) data = { data: servers };
  else if (p.includes('/players')) data = { data: { players:[], adminIds:[], bannedIds:[], live:false } };
  else if (p.includes('/config/commands') || p.includes('/config')) data = { data: { Name:'测试服', Mode:'NORMAL', Port:'27015', Map:'PEI', Perspective:'BOTH', PVE:true } };
  else if (p.includes('/settings/security-status')) data = { data: { passwordHash:'argon2', recoveryCodesRemaining:6, credentialRedaction:true } };
  else if (p.includes('/audit')) data = { data: [] };
  else data = { data: {} };
  await route.fulfill({ status:200, contentType:'application/json', body: JSON.stringify(data) });
});

const pages = [
  { path:'/', name:'dashboard' },
  { path:'/config/commands', name:'config' },
  { path:'/settings', name:'settings' },
];
for (const pg of pages) {
  await page.goto('http://127.0.0.1:4188'+pg.path, { waitUntil:'domcontentloaded' });
  await page.waitForTimeout(2500);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const bodyText = (await page.locator('body').innerText()).slice(0,120).replace(/\n/g,'|');
  console.log(pg.name, '溢出:', overflow, '顶栏:', await page.locator('.panel-mobile-header').count(), '内容:', bodyText);
  await page.screenshot({ path:`C:/Users/zhoubai/WorkBuddy/2026-11-21-13-47-53/shot-${pg.name}.png`, fullPage:false, animations:'disabled', timeout:8000 });
}
await browser.close();
