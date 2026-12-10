import sys,json,pathlib,subprocess,hashlib,statistics,collections
base=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
row=next(q for q in json.loads((base/'report.json').read_text())['rows'] if q['key']=='deflection-plate-contact');f=row['sourceFrames'];assert f[0]['sha256']==f[1]['sha256'] and f[0]['t']==f[1]['t']
pn=base/f[0]['file'];mv=base/next(o['file'] for o in row['objects'] if o['format']=='webm')
data=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_frames','-of','json',str(mv)]));stream=data['streams'][0];codec=stream['codec_name'];(out/'probe.json').write_text(json.dumps(data,indent=2))
def run(args):return subprocess.check_output(['ffmpeg','-v','error']+args)
def get(input,dec=None,out_format='rgba'):
 return run((['-c:v',dec] if dec else [])+['-i',str(input),'-vf','scale=96:56:flags=area,format='+out_format,'-vsync','0','-f','rawvideo','-'])
def diff(a,b):return sum(abs(x-y) for x,y in zip(a,b))/len(a)
def matte(im,bg):return bytes(round(im[i]*im[i//4*4+3]/255+bg*(1-im[i//4*4+3]/255)) for i in range(len(im)) if i%4!=3)
def colors(im):return collections.Counter(tuple(im[i:i+4]) for i in range(0,len(im),4)).most_common(8)
def snap(p,dec=None):
 args=(['-c:v',dec] if dec else [])+['-i',str(p),'-vf','scale=800:-1','-frames:v','1','-f','image2pipe','-vcodec','png','-'];return run(args)
source=get(pn);N=96*56*4
(out/'actual.png').write_bytes(snap(pn));value={'stream':stream,'frameTimes':[f.get('best_effort_timestamp_time') for f in data['frames'] if f.get('media_type')=='video'],'actualSourceRGBA':colors(source),'actualSourceAlpha':collections.Counter(source[3::4]),'physicalReadouts':row['recordedClock'],'actualSource':f,'movieHash':hashlib.sha256(mv.read_bytes()).hexdigest(),'arms':[]}
for dec in [None,('libvpx-vp9' if codec=='vp9' else 'libvpx')]:
 try:raw=get(mv,dec);frames=[raw[i:i+N] for i in range(0,len(raw),N)]; assert frames and all(len(v)==N for v in frames); k=dec or 'native';(out/(k+'-first.png')).write_bytes(snap(mv,dec));(out/(k+'-last.rgba96')).write_bytes(frames[-1]);value['arms'].append({'dec':k,'frames':len(frames),'firstColors':colors(frames[0]),'lastColors':colors(frames[-1]),'firstAlpha':collections.Counter(frames[0][3::4]),'lastAlpha':collections.Counter(frames[-1][3::4]),'worstVsFirstRGBAMean':max(diff(frames[0],v) for v in frames),'worstBlackMatteVsOriginal':max(diff(matte(source,0),matte(v,0)) for v in frames),'worstWhiteMatteVsOriginal':max(diff(matte(source,255),matte(v,255)) for v in frames),'sequenceBlackMatteVsOriginal':[round(diff(matte(source,0),matte(v,0)),4) for v in frames]})
 except Exception as e:value['arms'].append({'decoder':dec,'error':repr(e)})
(out/'diagnosis.json').write_text(json.dumps(value,indent=2))
