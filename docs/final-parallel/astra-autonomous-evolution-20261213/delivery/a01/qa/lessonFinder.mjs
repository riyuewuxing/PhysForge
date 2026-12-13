// MIT. Separate, optional offline teacher index. No data, network calls or application runtime.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {launchBrowser} from './isolatedServer.mjs';

const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const digest=(b,type='hex')=>createHash('sha256').update(b).digest(type);
const read=f=>JSON.parse(fs.readFileSync(new URL(f,import.meta.url)));
const {topics,items,product,source}=read('./stocks.json'),groups=read('./shards.json');
const expect=Object.values(groups).flat().sort();
assert.equal(product,process.env.PF_UI_PRODUCT);assert.equal(source,process.env.PF_ART_SOURCE);
assert.equal(expect.length,225);assert.equal(new Set(expect).size,225);
assert.deepEqual(items.map(r=>r.id).sort(),expect);
const models=Object.values(topics).flatMap(t=>Object.keys(t));assert.equal(new Set(models).size,42);
const style="*{box-sizing:border-box}\n:root{color-scheme:light;--ink:#112e38;--mute:#445e68;--water:#006359;--line:#cbd9d4;--paper:#f5f7f2;--card:#fff;--act:#def4e9}\nbody{margin:0;background:var(--paper);color:var(--ink);font:16px/1.6 \"PingFang SC\",\"Microsoft YaHei\",system-ui,sans-serif}\nheader,nav,main,footer{width:min(100% - 2rem,1180px);margin:auto}\nheader{padding:1.5rem 0 .7rem}h1,h2,p{margin:.15rem 0}h1{font-size:clamp(1.9rem,4vw,2.75rem);line-height:1.35}\nheader strong{font:700 14px/1.4 ui-monospace,monospace;letter-spacing:.08em;color:var(--water)}\np,footer{color:var(--mute)}header p{margin-top:.35rem}\n#bar{border-bottom:1px solid var(--line);background:var(--paper)}\nnav{padding:.6rem 0 .85rem}form{display:flex;gap:.6rem;flex-wrap:wrap;align-items:center}\ninput,button{font:inherit;color:inherit;background:var(--card);border:1px solid #829a96;border-radius:9px;padding:.55rem .95rem;min-height:44px}\ninput{min-width:0;flex:1}input::placeholder{color:var(--mute)}\nbutton{cursor:pointer}button[aria-pressed=true],button:hover{background:var(--water);color:white;border-color:var(--water)}\n#tabs{display:flex;flex-wrap:wrap;gap:.45rem;margin:.75rem 0 0}\n#counter{color:var(--water);font-weight:700;white-space:nowrap}\nh2{display:flex;align-items:center;gap:.6em;font-size:1.3rem;margin:1.45rem 0 .75rem}\nh2 small{font-size:1rem;font-weight:400;color:var(--mute)}\nh2:after{content:\"\";border-top:1px solid var(--line);flex:1}\nul{list-style:none;padding:0;margin:0;display:grid;gap:.75rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr))}\nli>a{display:block;border:1px solid var(--line);border-radius:12px;padding:1rem;background:var(--card);color:inherit;text-decoration:none;height:100%;overflow-wrap:anywhere}\nli>a:hover{border-color:var(--water);box-shadow:0 2px 8px #16382f15}\n:focus-visible{outline:3px solid #236ebc;outline-offset:3px}\nli span{display:flex;align-items:flex-start;flex-wrap:wrap;gap:.35rem;justify-content:space-between;font-weight:600;font-size:.87rem;color:var(--water)}\nem{font-style:normal;letter-spacing:.02em;font-weight:600;padding:.1em .5em;background:var(--act);border-radius:5px}\n[data-kind=limit] em,[data-kind=paused] em{color:#74410b;background:#fff1d7}\n[data-kind=fixed] em{color:#8c2c32;background:#ffe7e6}\nb{display:block;font-size:1.1rem;line-height:1.5;margin:.45rem 0 .25rem}\nli small{color:var(--mute);display:block;font-size:.87rem}\nfooter{padding:2rem 0 2.5rem}footer a{color:var(--water)}[hidden]{display:none!important}\n#empty{margin:3.5rem 0}\n@media(min-height:780px) and (min-width:800px){#bar{position:sticky;top:0;z-index:1}}\n@media(max-width:620px){form label{display:none}#counter{width:100%;font-size:.93rem}button{padding:.5rem .72rem}header{padding-top:1rem}}\n@media(prefers-color-scheme:dark){:root{color-scheme:dark;--ink:#e6f5f4;--mute:#b0c7c6;--water:#90ead0;--line:#365754;--paper:#102323;--card:#172f2d;--act:#204b40}\nbutton[aria-pressed=true],button:hover{color:#102323}}\n@media print{#bar,footer a{display:none}li{break-inside:avoid}body{background:white;color:black}}";
const js="'use strict';\nconst all=s=>Array.from(document.querySelectorAll(s)),one=s=>document.querySelector(s);\nconst search=one('#search'),tabs=all('#tabs button'),sections=all('section');\nlet current='all';\nconst normalize=s=>s.normalize('NFKC').trim().toLowerCase();\nfunction update(){\n  const words=normalize(search.value).split(/\\s+/);let total=0;\n  for(const section of sections){\n    let count=0;\n    for(const row of section.querySelectorAll('li')){\n      const value=normalize(row.textContent+' '+row.querySelector('a').getAttribute('href'));\n      row.hidden=(current!=='all'&&current!==section.id)||!words.every(w=>value.includes(w));\n      if(!row.hidden)count++;\n    }\n    section.hidden=count===0;section.querySelector('h2 small').textContent=count+' 课';total+=count;\n  }\n  for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.value===current));\n  one('#counter').textContent=total+' / 225 课';one('#empty').hidden=total!==0;\n}\nsearch.addEventListener('input',update);\nfor(const tab of tabs)tab.addEventListener('click',()=>{current=tab.value;update();window.scrollTo(0,0);});\none('form').addEventListener('submit',e=>e.preventDefault());\none('#clear').addEventListener('click',()=>{search.value='';current='all';update();search.focus();window.scrollTo(0,0);});\nupdate();";
const tab=(v,title,on=false)=>'<button type="button" value="'+v+'" aria-pressed="'+on+'">'+esc(title)+'</button>';
const notes={
 full:['独立课','可断网打开 · 以课内可用操作为准'],
 limit:['限定课','仅限当前核准课，不扩展到其他模式'],
 paused:['静态示例','只读当前状态，保持暂停'],
 fixed:['仅首帧','只看初始画面，不播放、不改参、不导出']
};
function kind(r) {
 if(groups['native-fixed'].includes(r.id))return 'fixed';
 if(!groups['native-limit'].includes(r.id))return 'full';
 return /PAUSED|STATIC_EVENT/.test(r.authorization)?'paused':'limit';
}
function card(r,label) {
 const type=kind(r),[badge,hint]=notes[type];
 assert.match(r.id,/^[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+$/);
 assert.ok(r.title.trim());assert.match(r.sha256,/^[0-9a-f]{64}$/);
 const name=r.title.replace(/^\s*\d+\.\s+/,'');
 return '<li data-kind="'+type+'"><a href="native/'+r.id+'.html"><span>'+esc(label)+'<em>'+badge+'</em></span><b>'+esc(name)+'</b><small>'+hint+'</small></a></li>';
}
let tabs=tab('all','全部',true),sections='';
for(const [i,[title,domain]] of Object.entries(topics).entries()){
 const id='group-'+i;
 const rows=Object.entries(domain).flatMap(([model,label])=>items.filter(r=>r.id.split('/')[0]===model)
  .sort((x,y)=>x.title.localeCompare(y.title,'zh-CN',{numeric:true})).map(r=>card(r,label)));
 assert.ok(rows.length);
 tabs+=tab(id,title);
 sections+='<section id="'+id+'"><h2>'+esc(title)+' <small>'+rows.length+' 课</small></h2><ul>'+rows.join('\n')+'</ul></section>';
}
const html=`<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'sha256-${digest(style,'base64')}'; script-src 'sha256-${digest(js,'base64')}'; base-uri 'none'; form-action 'none'; connect-src 'none'">
<title>PhysForge · 离线课堂</title><style>${style}</style></head>
<body id="top">
<header><strong>PHYSFORGE &nbsp; / &nbsp; V4 · 离线备课</strong>
<h1>选一节物理课</h1><p>解压整包后使用。下列链接直接打开独立课件，浏览器返回即可换课。</p>
<p>194 节独立课 · 26 节限定课（含静态示例） · 5 节仅首帧。按每张卡片的提示使用。</p></header>
<div id="bar"><nav aria-label="课堂检索">
<form><label for="search">查找课件</label><input id="search" type="search" autocomplete="off" aria-label="查找课件" placeholder="试试：单杆、全反射、RC">
<button id="clear" type="button">清空</button><output id="counter" aria-live="polite">225 / 225 课</output></form>
<div id="tabs">${tabs}</div></nav></div><main>
<p id="empty" hidden>没有匹配的课件。清空后可换个关键词，或选择“全部”再搜索。</p>
<noscript>当前浏览器不支持筛选。可直接浏览下列目录，或使用页面查找。</noscript>${sections}</main>
<footer><a href="#top">返回检索</a>　技术候选 · ${product.slice(0,8)}　完整身份与使用范围见包内 INDEX.json 和 START.txt。</footer>
<script>${js}</script></body></html>\n`;
const out='evidence';fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(out+'/START.html',html,{flag:'wx'});
const target='em-induction-double-rod/single-rod-battery-drive';
const native=JSON.parse(fs.readFileSync('native/products/native.json'));
assert.equal(native.product,product);assert.equal(native.source,source);
assert.deepEqual(native.rows.map(r=>r.model+'/'+r.preset).sort(),groups['native-1'].slice().sort());
const mounted=items.find(r=>r.id===target),file='native/'+target+'.html',b=fs.readFileSync('native/products/'+target+'.html');
assert.equal(digest(b),mounted.sha256);assert.equal(native.rows.find(r=>r.file===target+'.html').sha256,mounted.sha256);
const tmp='trial';fs.mkdirSync(path.dirname(tmp+'/'+file),{recursive:true});fs.writeFileSync(tmp+'/'+file,b);
fs.copyFileSync(out+'/START.html',tmp+'/START.html');
const url=pathToFileURL(path.resolve(tmp,'START.html')).href;
const report={product,source,runner:process.env.GITHUB_SHA,index:digest(html),lesson:digest(b),rows:[],errors:[],external:[]};
const browser=await launchBrowser();
try{
 for(const [width,height,colorScheme] of [[390,844,'light'],[1024,571,'dark'],[1729,863,'light']]){
   const ctx=await browser.newContext({viewport:{width,height},colorScheme,offline:true,serviceWorkers:'block'});
   const p=await ctx.newPage();p.setDefaultTimeout(12000);
   p.on('pageerror',e=>report.errors.push(e.message));
   await ctx.route(/^https?:/,r=>{report.external.push(r.request().url());return r.abort();});
   await p.goto(url);
   const live=p.locator('li:visible'),tabs=p.locator('#tabs button'),q=p.locator('#search');
   assert.deepEqual((await p.locator('li a').evaluateAll(links=>links.map(a=>a.getAttribute('href')))).sort(),expect.map(k=>'native/'+k+'.html').sort());
   assert.equal(await live.count(),225);assert.equal(await tabs.count(),7);
   const counts=await p.locator('li').evaluateAll(rows=>rows.reduce((a,r)=>(a[r.dataset.kind]=(a[r.dataset.kind]||0)+1,a),{}));
   assert.deepEqual(counts,{full:194,limit:23,paused:3,fixed:5});
   const geometry=await p.evaluate(()=>({wide:document.documentElement.scrollWidth>innerWidth,wrap:[...document.querySelectorAll('li a,button')].filter(a=>a.scrollWidth>a.clientWidth+1||a.getBoundingClientRect().height<44).length}));
   assert.deepEqual(geometry,{wide:false,wrap:0});
   await p.screenshot({path:out+'/start-'+width+'.png'});
   const topicCounts=[];
   for(let i=1;i<7;i++){await tabs.nth(i).click();topicCounts.push(await live.count());}
   assert.equal(topicCounts.reduce((a,b)=>a+b,0),225);
   await q.fill('zz-no-results');assert.equal(await live.count(),0);assert.ok(await p.locator('#empty').isVisible());
   await p.locator('#clear').click();assert.equal(await live.count(),225);
   await q.fill('单杆 反电动势');const choice=p.locator('a[href="'+file+'"]');
   assert.equal(await live.count(),1);assert.ok(await choice.isVisible());
   await p.screenshot({path:out+'/found-'+width+'.png'});
   await choice.focus();await p.keyboard.press('Enter');
   const shell=p.getByTestId('singlefile-shell');await shell.waitFor();
   assert.equal(await shell.getAttribute('data-active-preset'),target.split('/')[1]);
   assert.equal(await shell.getAttribute('data-model-id'),target.split('/')[0]);
   await p.goBack();await q.waitFor();assert.equal(p.url(),url);
   await p.locator('#clear').click();assert.equal(await live.count(),225);
   report.rows.push({width,height,colorScheme,counts,geometry,topicCounts,opened:target,returned:true});
   await ctx.close();
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
}finally{await browser.close();fs.writeFileSync(out+'/guide.json',JSON.stringify(report,null,2)+'\n');}
