import pathlib,subprocess,json,hashlib
d=next(pathlib.Path('evidence').glob('exports-*'));p=d/'report.json';r=json.loads(p.read_text());out=[]
for row in r['rows']:
 if row['status']!='PASS':raise ValueError((row['key'],row.get('error')))
 path=d/next(x['file'] for x in row['objects'] if x['format']=='webm')
 probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-count_frames','-show_entries','stream=width,height,codec_name,nb_read_frames','-of','json',str(path)]))['streams'][0]
 assert int(probe['nb_read_frames'])>=1 and probe['codec_name'] in ('vp8','vp9','av1'),probe
 f=row['sourceFrames'];assert [probe['width'],probe['height']]==[f[0]['width'],f[0]['height']]
 raw=subprocess.check_output(['ffmpeg','-v','error','-i',str(path),'-vf','scale=96:56:flags=area,format=rgb24','-vsync','0','-f','rawvideo','-'])
 step=96*56*3;assert len(raw)%step==0;frames=[raw[i:i+step] for i in range(0,len(raw),step)];assert len(frames)==int(probe['nb_read_frames'])
 dif=lambda u,v:sum(abs(a-b) for a,b in zip(u,v))/len(u)
 metrics={'frames':len(frames),'decodedUnique':len({hashlib.sha256(v).digest() for v in frames}),'firstLastRGBmeanDelta':dif(frames[0],frames[-1])}
 if row['key']=='deflection-plate-contact':
  assert f[0]['sha256']==f[1]['sha256'] and f[0]['t']==f[1]['t']
  actual=subprocess.check_output(['ffmpeg','-v','error','-i',str(d/f[0]['file']),'-vf','scale=96:56:flags=area,format=rgb24','-frames:v','1','-f','rawvideo','-'])
  worst=max(dif(actual,x) for x in frames);metrics['actualSourceRGBWorstMeanDelta']=worst;assert worst<10 and all(dif(frames[0],x)<2 for x in frames),'held video not the actual painted physical endpoint'
 out.append({'key':row['key'],'stream':probe,'rawVideoSha':hashlib.sha256(path.read_bytes()).hexdigest(),'physicalTimes':row['recordedClock'],'metrics':metrics})
(d/'decoded-video.json').write_text(json.dumps({'rows':out,'note':'Real FFmpeg decode against actual retained source; repeated held pictures are not evidence of physics changes or native 60Hz.'},indent=2))
