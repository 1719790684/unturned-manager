import { chromium } from 'playwright';
const TOKEN=process.env.TOKEN;
const browser=await chromium.launch();
const ctx=await browser.newContext({viewport:{width:390,height:844}});
const page=await ctx.newPage();
await page.addInitScript(t=>localStorage.setItem('refreshToken',t),TOKEN);
await page.route('**/*.{woff,woff2,ttf,otf,eot}',r=>r.abort());
await page.goto('http://192.168.5.27:3020/config/commands',{waitUntil:'domcontentloaded'});
await page.waitForTimeout(4500);

// 提取主内容区所有输入框/按钮/选择框的实际尺寸和字号
const report = await page.evaluate(() => {
  const out = { inputs:[], buttons:[], selects:[], headings:[], bodyFont:getComputedStyle(document.body).fontSize };
  const my = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return { tag:el.tagName, text:(el.textContent||el.value||'').trim().slice(0,30), w:Math.round(r.width), h:Math.round(r.height), font:s.fontSize, color:s.color };
  };
  document.querySelectorAll('.panel-main input').forEach(el=>out.inputs.push(my(el)));
  document.querySelectorAll('.panel-main button').forEach(el=>out.buttons.push(my(el)));
  document.querySelectorAll('.panel-main select, .panel-main [role="combobox"]').forEach(el=>out.selects.push(my(el)));
  document.querySelectorAll('.panel-main h1,.panel-main h2,.panel-main h3,.panel-main [class*="font-medium"],.panel-main fieldset legend').forEach(el=>out.headings.push(my(el)));
  return out;
});
console.log('body字号',report.bodyFont);
console.log('\n=== 输入框 (前12) ===');
report.inputs.slice(0,12).forEach(i=>console.log(`${i.tag} "${i.text}" ${i.w}x${i.h} font=${i.font}`));
console.log('\n=== 按钮 (前15) ===');
report.buttons.slice(0,15).forEach(i=>console.log(`${i.tag} "${i.text}" ${i.w}x${i.h} font=${i.font}`));
console.log('\n=== 选择框 ===');
report.selects.slice(0,10).forEach(i=>console.log(`${i.tag} "${i.text}" ${i.w}x${i.h} font=${i.font}`));
console.log('\n=== 标题 (前20) ===');
report.headings.slice(0,20).forEach(i=>console.log(`${i.tag} "${i.text}" ${i.w}x${i.h} font=${i.font} color=${i.color}`));
await browser.close();
