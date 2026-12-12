// Direct comparison on the two fulfilled production bundles. Never import or run bundle code.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const require=createRequire(import.meta.url), A=process.env.A01;
const load=(kind)=>require(path.resolve('node_modules/.pnpm/@babel+'+kind+'@7.29.15/node_modules/@babel/'+kind));
const {parse}=load('parser'),traverse=load('traverse').default;
const sha=b=>createHash('sha256').update(b).digest('hex');
const spec=JSON.parse(fs.readFileSync(A+'/G26C_CONFIRMED_WORKER_AND_ROUTES.json'));
assert.equal(spec.product,process.env.PF_PRODUCT);
const indexes={};
function index(code){
 const tree=parse(code,{sourceType:'module',errorRecovery:false});
 const ids=new Map();
 traverse(tree,{
   Identifier(p){
    const node=p.node,parent=p.parent;
    const binding=p.scope.getBinding(node.name),reference=p.isReferencedIdentifier(),declaration=p.isBindingIdentifier();
    const token={
      lo:node.start,hi:node.end,text:node.name,position:p.key,parent:parent.type,reference,declaration,
      source:binding?.identifier?.start??null,kind:binding?.kind??null,
      shorthand:parent.shorthand===true
    };
    const a=ids.get(node.start)??[];a.push(token);ids.set(node.start,a);
   }
 });
 return ids;
}
function compare(code,newCode){
 assert.equal(code.length,newCode.length);
 const lhs=index(code),rhs=index(newCode);
 assert.equal(lhs.size,rhs.size);
 const links=[],mask=[],occurrences=new Map();
 const replacement=new Map();
 for(const [n,tokens] of lhs){
  const match=rhs.get(n);assert.ok(match);assert.equal(tokens.length,match.length);
  for(let i=0;i<tokens.length;i++){
   const {text:x,...tx}=tokens[i],{text:y,...ty}=match[i];
   assert.deepEqual(tx,ty);
   if(x===y)continue;
   assert.ok((tx.reference||tx.declaration)&&!tx.shorthand&&tx.source!==null,JSON.stringify(tokens[i]));
   assert.equal(code.slice(tx.lo,tx.hi),x);
   assert.equal(newCode.slice(tx.lo,tx.hi),y);
   assert.notEqual(tx.position,'exported');assert.notEqual(tx.position,'imported');
   if(!replacement.has(tx.source))replacement.set(tx.source,[x,y]);
   else assert.deepEqual(replacement.get(tx.source),[x,y]);
   occurrences.set(tx.source,(occurrences.get(tx.source)||0)+1);
   links.push([tx.lo,tx.hi,tx.source,x,y,tx.kind]);
   if(tx.declaration&&tx.lo===tx.source)mask.push(tx.source);
  }
 }
 assert.ok(replacement.size>0);
 for(const k of replacement.keys())assert.ok(mask.includes(k));
 // Reconstitute exact output with only the enumerated identifier substitutions.
 let joined='',i=0;
 for(const [lo,hi,src,x,y] of links.sort((a,b)=>a[0]-b[0])){
  assert.ok(lo>=i);joined+=code.slice(i,lo)+y;i=hi;
 }
 assert.equal(sha(joined+code.slice(i)),sha(newCode));
 return {identifiersCompared:lhs.size,substitutions:links.length,renames:[...replacement].map(([k,[x,y]])=>[k,x,y,occurrences.get(k)]),links};
}
for(const [root,g]of Object.entries(spec.graph)){
 const previous='before/'+root,latest='after/'+root;
 const left=fs.readFileSync('old-cert/p03-closure-build/'+root.split('-')[0]+'.SHA256SUMS','utf8');
 const right=fs.readFileSync('new-cert/p03-closure-build/'+root.split('-')[0]+'.SHA256SUMS','utf8');
 const hashes=body=>new Map(body.trim().split('\n').map(t=>[t.split('  ')[1].replace(/^\.\//,''),t.split('  ')[0]]));
 assert.equal(sha(left),spec.oldManifest[root]);assert.equal(sha(right),spec.newManifest[root]);
 const a=hashes(left),b=hashes(right);assert.equal(a.size,648);assert.equal(b.size,648);
 for(const [k,v]of a)assert.equal(sha(fs.readFileSync(previous+k)),v);
 for(const [k,v]of b)assert.equal(sha(fs.readFileSync(latest+k)),v);
 const mapping=new Map([...g.renamed,...g.changed].filter(([k,v])=>k!==v).map(([k,v])=>[path.basename(k),path.basename(v)]));
 const normal=new RegExp([...mapping.keys()].sort((a,b)=>b.length-a.length).map(x=>x.replaceAll('.','\\.')).join('|'),'g');
 const read=k=>fs.readFileSync(previous+k,'utf8').replace(normal,f=>mapping.get(f));
 const receipt=[];
 const unchanged=[...a].filter(([k,v])=>b.get(k)===v);
 assert.equal(unchanged.length,388);
 const all=[...g.renamed,...g.changed];
 assert.equal(new Set(all.map(t=>t[0])).size,260);assert.equal(new Set(all.map(t=>t[1])).size,260);
 for(const [k,v,u,w]of all){assert.equal(a.get(k),u);assert.equal(b.get(v),w);}
 for(const [k,v]of g.renamed)assert.equal(sha(read(k)),b.get(v));
 for(const [k,v]of g.changed){
  if(!/^(assets\/(AiCopilotDrawer|AnalysisLabDrawer)-)/.test(k))continue;
  const left=read(k),right=fs.readFileSync(latest+v,'utf8');
  receipt.push({file:k,new:v,originBytes:[a.get(k),b.get(v)],afterImportRenames:sha(left),proof:compare(left,right)});
 }
 assert.equal(receipt.length,g.material.filter(x=>/^assets\/(AiCopilotDrawer|AnalysisLabDrawer)-/.test(x[0])).length);
 // Normalize only the explicitly audited service-worker URL table. Verify
 // every path, actual MD5, ordered multiplicities as well as code bindings.
 function sw(text,dir){
   const paths=[];
   const js=text.replace(/\{url:"([^"]+)",revision:(?:"([a-f0-9]{32})"|null)\}/g,(_,url,md5)=>{
     const key=url.replace(/^\/PhysForge\//,'/').replace(/^\//,'');
     assert.ok(!key.includes('..')&&fs.existsSync(dir+key));
     if(md5)assert.equal(createHash('md5').update(fs.readFileSync(dir+key)).digest('hex'),md5);
     paths.push([key,!!md5]);
     return '0';
   });
   assert.equal(paths.length,607);assert.equal(new Set(paths.map(t=>t[0])).size,606);
   const typed=paths.filter(t=>t[1]).map(t=>t[0]);
   assert.equal(typed.length,296);assert.equal(new Set(typed).size,295);
   assert.deepEqual(typed.filter((p,i)=>typed.indexOf(p)!==i),['icon.svg']);
   return {js,paths};
 }
 const u=sw(fs.readFileSync(previous+'sw.js','utf8'),previous),v=sw(fs.readFileSync(latest+'sw.js','utf8'),latest);
 const translate=(path)=>path.replace(normal,f=>mapping.get(f));
 const prior=u.paths.map(([p,typed])=>[translate(p),typed]).sort();
 assert.deepEqual(prior,v.paths.slice().sort());
 const body=translate(u.js);
 const worker={after:sha(v.js),before:sha(body),testedURLs:prior.length,actualMD5:295,entriesWithMD5:296,twice:'icon.svg',pairsDigest:sha(JSON.stringify(prior)),proof:body===v.js?null:compare(body,v.js)};
 indexes[root]={worker,before:sha(left),after:sha(right),unchanged:unchanged.length,importsOnly:g.renamed.length,receipt};
}
fs.writeFileSync('evidence/bindings.json',JSON.stringify({product:spec.product,previous:spec.previous,runner:process.env.GITHUB_SHA,indexes},null,2)+'\n');
console.log(Object.entries(indexes).map(([o,i])=>[o,i.receipt.map(x=>[x.proof.identifiersCompared,x.proof.substitutions])]));
