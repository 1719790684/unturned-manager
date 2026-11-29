import { chromium } from 'playwright';
const ACCESS=process.env.ACCESS;
const browser=await chromium.launch();
const ctx=await browser.newContext({viewport:{width:390,height:844}});
const page=await ctx.newPage();
// 拦截 refresh，直接返回真实 accessToken（绕开 rotation）
page.on('request', r => { if(r.url().includes('/api/')) console.log('API_REQ', new URL(r.url()).pathname, r.method()); });
await page.route('**/api/auth/refresh', async route => {
  await route.fulfill({status:200,contentType:'application/json',
    body:JSON.stringify({data:{accessToken:ACCESS,refreshToken:'fake-refresh-never-used'}})});
});
await page.addInitScript(()=>{localStorage.setItem('refreshToken','injected-for-screenshot');localStorage.setItem('unturned-manager.currentServerId','zhoubaiTest001');});
await page.route('**/*.{woff,woff2,ttf,otf,eot}',r=>r.abort());

await page.route('**/api/servers', async route => {
  await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({data:[{id:'zhoubaiTest001',name:'zhoubaiTest001',gamePort:27015,ownerSteamId:'76561198296194775',installDir:'/opt/unturned',startCommand:'./ServerHelper.sh',state:'RUNNING'}]})});
});
await page.route('**/api/servers/zhoubaiTest001/config/commands', async route => {
  await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({data:{Name:'测试服',Mode:'NORMAL',Port:'27015',Map:'PEI',Perspective:'BOTH',PVE:true,MaxPlayers:'20'}})});
});

await page.goto('http://192.168.5.27:3020/config/commands',{waitUntil:'domcontentloaded'});
await page.waitForTimeout(5000);

const report = await page.evaluate(() => {
  const out = { inputs:[], buttons:[], selects:[], headings:[], sections:[], bodyFont:getComputedStyle(document.body).fontSize, title:document.title };
  const my=(el)=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);
    return {tag:el.tagName,text:(el.textContent||el.value||'').trim().slice(0,28),w:Math.round(r.width),h:Math.round(r.height),font:s.fontSize,weight:s.fontWeight,color:s.color};};
  document.querySelectorAll('.panel-main input').forEach(el=>out.inputs.push(my(el)));
  document.querySelectorAll('.panel-main button').forEach(el=>out.buttons.push(my(el)));
  document.querySelectorAll('.panel-main select,.panel-main [role="combobox"]').forEach(el=>out.selects.push(my(el)));
  document.querySelectorAll('.panel-main h1,.panel-main h2,.panel-main h3,.panel-main legend').forEach(el=>out.headings.push(my(el)));
  // 配置模块标题——ConfigSection 的 legend 或标题栏
  document.querySelectorAll('.panel-main fieldset,.panel-main [class*="fieldset"]').forEach(el=>out.sections.push(my(el)));
  return out;
});
console.log('body字号',report.bodyFont);
const uniq=(arr)=>{const seen=new Set();return arr.filter(x=>{const k=x.text+x.w+'x'+x.h;if(seen.has(k))return false;seen.add(k);return true;});};
console.log('\n=== 输入框',report.inputs.length,'个(去重前12) ===');
uniq(report.inputs).slice(0,12).forEach(i=>console.log(`"${i.text}" ${i.w}x${i.h} font=${i.font}`));
console.log('\n=== 按钮',report.buttons.length,'个(去重前18) ===');
uniq(report.buttons).slice(0,18).forEach(i=>console.log(`"${i.text}" ${i.w}x${i.h} font=${i.font}`));
console.log('\n=== 选择框',report.selects.length,'个 ===');
uniq(report.selects).slice(0,10).forEach(i=>console.log(`"${i.text}" ${i.w}x${i.h} font=${i.font}`));
console.log('\n=== 标题',report.headings.length,'个 ===');
uniq(report.headings).slice(0,25).forEach(i=>console.log(`${i.tag} "${i.text}" ${i.w}x${i.h} font=${i.font} weight=${i.weight}`));
await browser.close();
