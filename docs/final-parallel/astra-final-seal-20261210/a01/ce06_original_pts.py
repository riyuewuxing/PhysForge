from pathlib import Path
import os,sys,subprocess as sp,json,hashlib
base=os.environ['PF_BASE'];pack=os.environ['PF_CLASSROOM'];root=Path('original')/('exports-'+base+'-'+pack)
report=root/'report.json';data=json.loads(report.read_text());h=lambda x:hashlib.sha256(x).hexdigest();assert data['product']==os.environ['PF_PRODUCT'];receipt={'product':data['product'],'source':os.environ['GITHUB_SHA'],'nativeReport':h(report.read_bytes()),'base':base,'pack':pack,'ffmpeg':sp.check_output(['ffmpeg','-version'],text=True).splitlines()[0],'rows':[]}
assert data['source']=='8560e1b8c7ef5238a1a73a13c9b6349b3adc8e3f' and h(report.read_bytes())=={"root":"bdf061c4227fe1ef36957934331f39c22ef4619fa34c1b4b5615e4c83bf8f0a1","pages":"99a57a82eacec9a40bc3720fef707cc9235e1238e3f80aada93d793a72025421"}[base]
assert len(data['rows'])==8 and len(set(t['key']for t in data['rows']))==8
for row in data['rows']:
 assert pack=='e02' and row['key'] in ["open-switch-distance-invariant","closed-switch-const-u","millikan-oil-drop-balance","top-plate-grounded-potential","millikan-free-fall","millikan-rise-contact","capacitor-reversed-polarity","capacitor-reference-double-gap"];held=row['key'] not in ['millikan-free-fall','millikan-rise-contact']; assert row['actualPlayback']['held']==held
 if row['key']=='top-plate-grounded-potential':
  assert row['status']=='HOLD' and 'mediaTime' in row['error'] and '0.5' in row['error']
 else:assert row['status']=='PASS'
 assert len({o['format'] for o in row['objects']})==6
 for o in row['objects']:
  assert Path(o['file']).name==o['file'];raw=(root/o['file']).read_bytes(); assert len(raw)==o['bytes'] and h(raw)==o['sha256']
 movie=next(x for x in row['objects'] if x['format']=='webm');fn=str(root/movie['file']);streams=json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-of','json',fn]))['streams']; v=next(s for s in streams if s['codec_type']=='video');assert [v['width'],v['height']]==[row['sourceFrames'][0]['width'],row['sourceFrames'][0]['height']]
 command=['ffmpeg','-v','error','-threads','1','-i',fn,'-map','0:v:0','-vf','scale=96:56','-fps_mode','passthrough','-pix_fmt','rgb24','-f','rawvideo','-']
 raw=sp.check_output(command);n=96*56*3;assert len(raw)%n==0;frames=[raw[i:i+n] for i in range(0,len(raw),n)];assert len(frames)>=2
 digest=[h(a) for a in frames];delta=[sum(abs(a-b) for a,b in zip(frames[0],x))/n for x in frames];clock=row['recordedClock']
 if held:assert max(delta)<2 and clock==[0,0] and row['sourceFrames'][0]['sha256']==row['sourceFrames'][-1]['sha256']
 else:assert clock[1]>clock[0] and max(delta)>0 and len(set(digest))>1 and row['sourceFrames'][0]['sha256']!=row['sourceFrames'][-1]['sha256']
 pts=[float(x['pts_time'])for x in json.loads(sp.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_frames','-show_entries','frame=pts_time','-of','json',fn]))['frames']]
 assert len(pts)==len(frames) and all(a<=b for a,b in zip(pts,pts[1:]))
 receipt['rows'].append({'key':row['key'],'pts':pts,'browserStatus':row['status'],'browserHalfSecondGatePassed':(row['actualPlayback']['frames'][-1]['mediaTime']-row['actualPlayback']['frames'][0]['mediaTime']>0.5)if held else None,'held':held,'rawWebM':movie,'inputClock':clock,'codec':v['codec_name'],'decoded':len(frames),'unique':len(set(digest)),'maxMeanDiff':max(delta),'frameSha256':digest,'command':command})
(Path('evidence')/'preserved-input.json').write_text(json.dumps(receipt,indent=2)+'\n');print('Independent characterization ONLY, original browser failures remain red:',len(receipt['rows']))
