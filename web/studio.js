// Project and take helpers. Project schema 1 remains readable by older studios.
(function(root){
'use strict';
const asText = x => typeof x === 'string' ? x : '';
const fallbackName = index => index ? 'Voice B' : 'Voice A';
function voice(data={},i=0) {
  const name=asText(data.name).slice(0,48);
  return {
    name:name || fallbackName(i), source:data.source==='saved'?'saved':'clip',
    file:asText(data.file), saved:asText(data.saved), save:data.save===true,
    transcriptMode:data.transcriptMode==='manual'?'manual':'auto',
    transcript:asText(data.transcript), language:asText(data.language)||'auto'
  };
}
function project(input) {
  if(input?.format!=='drama3-audio-studio'||input.version!==1||
     ![1,2].includes(input.count)||typeof input.text!=='string'||
     !Array.isArray(input.voices)||input.voices.length<input.count||
     input.voices.some(v=>!v||typeof v!=='object'||Array.isArray(v)))
    throw Error('Open a project saved by Audio Studio. The current draft is unchanged.');
  const obj={
    format:input.format,version:1,count:input.count,text:input.text,
    voices:[0,1].map(i=>voice(input.voices[i],i)),
    seed:Number.isSafeInteger(input.seed)&&input.seed>=0?input.seed:0,
    randomSeed:input.randomSeed!==false,shorten:input.shorten!==false,
    prefix:asText(input.prefix)||'drama3/dialogue',
    audioFormat:['flac','mp3','opus'].includes(input.audioFormat)?input.audioFormat:'flac',
    batch:[1,2,3,4].includes(input.batch)?input.batch:1
  };
  for(const group of ['model','codec','asr','generation']){
    obj[group]=Object.fromEntries(Object.entries(input[group]||{}).filter(([k,v])=>
      /^[a-z][a-z0-9_]*$/.test(k)&&['string','boolean','number'].includes(typeof v)));
  }
  return obj;
}
function lines(state) {
  const result=[];
  state.text.split('\n').forEach((part,index)=>{
    const text=part.trim();
    if(!text)return;
    const m=text.match(/^<\|speaker:([01])\|>\s*/);
    const name=state.voices[Number(m?.[1]||0)]?.name||'Voice A';
    result.push({index,text,label:(index+1)+' · '+name+' — '+text.slice(m?.[0].length||0).slice(0,72)});
  });
  return result;
}
function take(state,line,ordinal){
  const request=structuredClone(state);
  if(line!==null){
    const row=lines(state).find(item=>item.index===line);
    if(!row)throw Error('Pick a line with text first.');
    request.text=row.text;
    request.line=line+1;
  }
  if(state.randomSeed){
    const a=crypto.getRandomValues(new Uint32Array(2));
    request.seed=a[0]*1048576+(a[1]&1048575);
  }else request.seed=state.seed+ordinal;
  if(!Number.isSafeInteger(request.seed)||request.seed<0)
    throw Error('Choose a lower whole-number seed for these takes.');
  if(!/^[\w\-/ ]{1,160}$/.test(request.prefix)||request.prefix.split('/').some(p=>!p.trim()))
    throw Error('Enter a relative output prefix using letters, digits, spaces, dashes or underscores.');
  if(ordinal)for(const v of request.voices)v.save=false;
  return request;
}
function viewURL(file) {
  return '/view?'+new URLSearchParams({filename:file.filename,subfolder:file.subfolder||'',type:file.type||'output'});
}
function clipURL(file) {
  const parts=file.replace(/\\/g,'/').split('/');
  if(parts.some(s=>!s||s==='.'||s==='..'||s.includes(':')))throw Error('Select a recording from the ComfyUI input folder.');
  return viewURL({filename:parts.pop(),subfolder:parts.join('/'),type:'input'});
}
function filesFrom(history) {
  const result=[];
  for(const output of Object.values(history.outputs||{}))for(const key of ['audio','audios'])
    for(const f of output[key]||[])if(f.filename&&!result.some(x=>x.filename===f.filename&&x.subfolder===f.subfolder))
      result.push({filename:f.filename,subfolder:f.subfolder||'',type:f.type||'output'});
  return result;
}
function peaks(pcm,width){
  const p=new Float32Array(width);
  for(let i=0;i<pcm.length;i++){
    const index=Math.floor(i*width/pcm.length);
    p[index]=Math.max(p[index],Math.abs(pcm[i]));
  }
  return p;
}
// Cache the small envelope only. Decoding is optional and local to this browser.
const waves=new Map();
async function envelope(url) {
  if(waves.has(url))return waves.get(url);
  const task=(async()=>{
    const r=await fetch(url,{signal:AbortSignal.timeout(20000)});
    if(!r.ok)throw Error('Recording unavailable.');
    const limit=24*1024*1024;
    if(Number(r.headers.get('Content-Length'))>limit){await r.body?.cancel();throw Error('Clip exceeds 24 MiB.');}
    const data=await r.arrayBuffer();
    if(data.byteLength>limit)throw Error('Clip exceeds 24 MiB.');
    const audio=await new OfflineAudioContext(1,1,16000).decodeAudioData(data);
    const bars=peaks(audio.getChannelData(0),240);
    for(let c=1;c<audio.numberOfChannels;c++){
      const extra=peaks(audio.getChannelData(c),bars.length);
      for(let i=0;i<bars.length;i++)bars[i]=Math.max(bars[i],extra[i]);
    }
    return {seconds:audio.duration,bars};
  })();
  if(waves.size>7)waves.delete(waves.keys().next().value);
  waves.set(url,task);
  try{return await task;}catch(e){waves.delete(url);throw e;}
}
async function waveform(card,url,index) {
  const canvas=document.createElement('canvas'),note=document.createElement('div');
  canvas.className='wave';canvas.width=720;canvas.height=104;canvas.setAttribute('aria-hidden','true');
  note.className='wave-note small muted';note.textContent='Reading waveform…';card.append(canvas,note);
  try{
    const {seconds,bars}=await envelope(url);
    note.textContent=seconds.toFixed(2)+' seconds · Reference';
    const ctx=canvas.getContext('2d');
    ctx.fillStyle=index?'#e9b78b':'#b2a0ff';
    bars.forEach((value,x)=>{const h=Math.max(2,Math.min(100,value*100));ctx.fillRect(3*x,52-h/2,2,h);});
  }catch{
    canvas.hidden=true;
    note.textContent='Waveform unavailable. Check the clip, format and size (24 MiB preview limit).';
    const audio=card.querySelector('audio');
    const duration=()=>{if(Number.isFinite(audio.duration))note.textContent=audio.duration.toFixed(2)+' seconds · Waveform unavailable';};
    duration();audio.addEventListener('loadedmetadata',duration,{once:true});
  }
}
function report(info,connected,pending){
  const names=['Drama3Loader','Drama3CodecLoader','Drama3EncodeVoice','Drama3SaveVoice',
    'Drama3LoadVoice','Drama3Generate','Drama3Decode','LoadAudio','Qwen3ASRLoader',
    'Qwen3ASRTranscribe','PreviewAny','SaveAudioAdvanced','SaveAudio'];
  // No raw errors, paths, user content, job IDs or enumerated filenames.
  return {studio:'1.1.0',time:new Date().toISOString(),connected,pending:!!pending,
    nodes:Object.fromEntries(names.map(n=>[n,!!info[n]])),
    supportsPinning:!!root.DramaGraph.definitions(info,'Drama3Loader').pin_experts,
    supportsGuidance:!!root.DramaGraph.definitions(info,'Drama3Generate').voice_guidance,
    formats:root.DramaGraph.formats(info),autoFrames:root.DramaGraph.autoFrames(info)};
}
root.StudioTools={voice,project,lines,take,viewURL,clipURL,filesFrom,waveform,peaks,report,fallbackName};
if(typeof module!=='undefined')module.exports=root.StudioTools;
})(globalThis);
