import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

const out='artifacts/p01-wave-cadence';
const read=(width,tag)=>JSON.parse(fs.readFileSync(path.join(out,width+'-'+tag+'.json'),'utf8'));
const result={schema:1,status:'NOT_VERIFIED',hardware:false,rows:[]};
try{
  for(const width of [1280,1920]){
    const all=['a1','b1','b2','a2'].map(tag=>read(width,tag));
    assert.deepEqual(all.map(r=>r.phase),['baseline','candidate','candidate','baseline']);
    assert.equal(new Set(all.map(a=>a.browser)).size,1);
    assert.equal(new Set(all.map(a=>a.entrySource.base)).size,1);
    assert.equal(new Set(all.map(a=>a.run)).size,1);
    assert.ok(all.every(a=>a.status==='MEASURED'&&a.rows.length===2));
    for(const host of ['web','file']){
      const entries=all.map(a=>a.rows.find(row=>row.host===host));
      assert.ok(entries.every(row=>row?.checks.length===2&&row.pngs.length===2));
      for(const row of entries){
        assert.deepEqual(row.checks,entries[0].checks,'identical deterministic states and canvas raster');
        for(const f of row.pngs){
          const b=fs.readFileSync(path.join(out,f.file));
          assert.equal(b.length,f.bytes);
          assert.equal(createHash('sha256').update(b).digest('hex'),f.sha256);
        }
      }
      const stat=(r,i)=>({
        tag:all[i].runTag,rate:r.cadence.rate,p95:r.cadence.p95,nominal60:r.nominal60,
        rasterUploads:r.cadence.rasterUploads,lookups:r.cadence.rasterCtxLookups,fieldFrames:r.cadence.distinctPaintedStates,
        sampleCount:r.cadence.intervals.length
      });
      const stats=entries.map(stat);
      assert.ok(stats[0].lookups>=stats[0].rasterUploads&&stats[3].lookups>=stats[3].rasterUploads);
      assert.equal(stats[1].lookups,0);
      assert.equal(stats[2].lookups,0);
      const avg=(a,b)=>[(a.rate+b.rate)/2,(a.p95+b.p95)/2];
      const oldAvg=avg(stats[0],stats[3]),newAvg=avg(stats[1],stats[2]);
      result.rows.push({width,host,stats,oldAvg,newAvg,rateDelta:newAvg[0]-oldAvg[0],p95Delta:newAvg[1]-oldAvg[1],
        canvasFramesBitIdentical:entries[0].checks.map(x=>({name:x.name,sha256:x.canvasPngSha256,width:x.width,height:x.height})),
        newNominalInBoth:stats[1].nominal60&&stats[2].nominal60});
    }
  }
  result.status='EXACT_RENDER_AND_CLOCK_PARITY_WITH_REPORTED_CADENCE';
}catch(e){result.error=String(e?.stack??e);console.error(result.error);process.exitCode=1;}
finally{fs.writeFileSync(path.join(out,'summary.json'),JSON.stringify(result,null,2)+'\n');
  for(const row of result.rows)console.log(row.width,row.host,row.oldAvg,row.newAvg,'nominal2/2',row.newNominalInBoth);}
