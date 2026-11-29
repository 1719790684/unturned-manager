import { chromium } from 'playwright';
const browser=await chromium.launch();
const ctx=await browser.newContext({viewport:{width:390,height:844}});
const page=await ctx.newPage();
await page.route('**/*.{woff,woff2,ttf,otf,eot}',r=>r.abort());
// 用最小 HTML 直接验证新 CSS 类的计算样式
await page.goto('http://127.0.0.1:4188/',{waitUntil:'domcontentloaded'});
const r = await page.evaluate(() => {
  // 注入测试元素验证 CSS 规则生效
  const fs=document.createElement('fieldset'); fs.className='panel-config-section';
  const lg=document.createElement('legend'); lg.className='panel-config-legend';
  lg.innerHTML='<span class="panel-config-legend-title"><span class="panel-config-legend-mark"></span><span>身份</span></span>';
  fs.appendChild(lg); document.body.appendChild(fs);
  const inp=document.createElement('input'); inp.className='panel-main-test';
  const main=document.createElement('div'); main.className='panel-main'; main.appendChild(inp); document.body.appendChild(main);
  const s=getComputedStyle(lg), t=getComputedStyle(lg.querySelector('span:last-child')), i=getComputedStyle(inp);
  return { legendFont:s.fontSize, legendWeight:s.fontWeight, legendColor:s.color, titleColor:t.color,
           markBg:getComputedStyle(lg.querySelector('.panel-config-legend-mark')).backgroundColor,
           sectionBorder:getComputedStyle(fs).borderColor, inputMinH:i.minHeight };
});
console.log(JSON.stringify(r,null,2));
await browser.close();
