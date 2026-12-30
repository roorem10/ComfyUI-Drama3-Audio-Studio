'use strict';
const $=id=>document.getElementById(id),KEY='drama3-studio-v1',PENDING=KEY+'-pending',TAKES=KEY+'-takes';
const example='<|speaker:0|>[sighs] I told you this would happen. We should have left an hour ago.\n<|speaker:1|>Oh, come on. [laughs] You say that every single time.\n<|speaker:0|>And every single time I’m right.\n<|speaker:1|>[whispers] Fine. But if we find the treasure, I’m keeping half.';
const S=StudioTools,G=DramaGraph,BACKUP=KEY+'-backup';
let info={},connected=false,ready=false,checking=false,uploading=false,busy=false,stopBatch=false;
let pending=readStore(PENDING,null),lastDetails=null,storageWarning=false;
let draft=S.project({format:'drama3-audio-studio',version:1,text:example,count:2,
  voices:[{},{}],seed:557830693349676});
let takes=readStore(TAKES,[]),pair=[null,null];
if(!Array.isArray(takes))takes=[];
takes=takes.filter(t=>t?.files?.[0]?.filename).slice(0,12);
function el(tag,cls,text) {
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(text!==undefined)node.textContent=text;
  return node;
}
function button(text,fn,cls='secondary'){
  const b=el('button',cls,text);
  b.type='button';b.onclick=fn;return b;
}
function labelFor(text,input){
  const label=el('label','',text);
  label.append(input);
  if(input.type==='checkbox')label.className='checklabel';
  return label;
}
function readStore(key,fallback){
  try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}
}
function store(key,value){
  try{
    if(value===null)localStorage.removeItem(key);
    else localStorage.setItem(key,JSON.stringify(value));
    return true;
  }catch{
    if(!storageWarning){
      storageWarning=true;
      $('notice').after(el('p','notice warn','Browser storage unavailable. Use Save project and keep this tab open for pending takes.'));
    }
    return false;
  }
}
function save(){
  store(KEY,draft);
  $('chars').textContent=draft.text.length.toLocaleString()+' characters';
  $('restore').disabled=busy||uploading||!readStore(BACKUP,null);
}
function backup(){
  store(BACKUP,draft);
  $('restore').disabled=false;
}
function status(message,kind=''){
  $('status').textContent=message;
  $('jobDot').className='dot '+kind;
}
function fail(e){
  status(e.message||String(e),'bad');
  $('errorDetails').hidden=false;
  $('errorText').textContent=e.details||e.stack||String(e);
}
function download(name,data){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
async function api(path,options={}){
  const r=await fetch(path,{...options,signal:AbortSignal.timeout(30000)});
  let data;
  try{data=await r.json();}catch{throw Error('Unreadable response from ComfyUI ('+r.status+').');}
  if(!r.ok){
    const e=Error(data.error?.message||data.error||'ComfyUI request failed ('+r.status+').');
    e.details=JSON.stringify(data,null,2);
    e.rejected=r.status>=400&&r.status<500&&!!data.error;
    throw e;
  }
  return data;
}
function choices(spec){
  return Array.isArray(spec?.[0])?spec[0]:spec?.[1]?.options;
}
function options(select,values,value,placeholder='Choose an option',caption=String){
  select.replaceChildren();
  if(!values.includes(value)){
    const missing=value?'Missing · '+value:placeholder;
    const old=new Option(missing,value??'');old.disabled=true;
    select.add(old);
  }
  for(const name of values)select.add(new Option(caption(name),name));
  select.value=value??'';
  select.classList.toggle('warn',!values.includes(value));
}
function select(values,value,change,placeholder,caption){
  const box=el('select');
  options(box,values,value,placeholder,caption);
  box.onchange=()=>{box.classList.remove('warn');change(box.value);save();};
  return box;
}
function updateButtons(){
  const locked=busy||uploading||checking||!!pending;
  $('generate').disabled=!ready||locked;
  $('generateLine').disabled=!ready||locked||!$('line').options.length;
  $('one').disabled=$('two').disabled=$('example').disabled=$('openProject').disabled=locked;
  $('restore').disabled=locked||!readStore(BACKUP,null);
  $('check').disabled=checking||busy||uploading;
  $('resume').hidden=busy||!pending;
  $('resume').textContent=pending?.id?'Resume checking this take':'Check ComfyUI before another submission';
  for(const item of document.querySelectorAll('#voices input,#voices button,#voices textarea,#voices select'))
    item.disabled=locked||item.dataset.unavailable==='true';
  for(const item of document.querySelectorAll('[data-preset]'))item.disabled=!ready||locked;
  $('generate').textContent=busy?'Working…':'▶ Generate audio';
}
function lineList(){
  const old=$('line').value;
  const rows=S.lines(draft);
  $('line').replaceChildren(...rows.map(r=>new Option(r.label,r.index)));
  if(rows.some(r=>String(r.index)===old))$('line').value=old;
  for(const i of [0,1])$('insert'+(i?'B':'A')).textContent='+ '+(draft.voices[i].name.trim()||S.fallbackName(i));
  updateButtons();
}
function renderVoice(i){
  const v=draft.voices[i],letter=i?'B':'A',card=el('div','voice-card');
  card.id='voice'+i;
  const heading=el('div','voice-heading'),name=el('input'),wrap=el('div','name-wrap');
  name.type='text';name.maxLength=48;name.value=v.name;name.placeholder=S.fallbackName(i);
  name.setAttribute('aria-label','Speaker name '+letter);
  name.oninput=()=>{v.name=name.value;lineList();save();};
  wrap.append(name,el('small','','Speaker '+i+' · Edit name'));
  heading.append(el('div','avatar',letter),wrap);
  card.append(heading,labelFor('Voice source',select(['clip','saved'],v.source,s=>{
    v.source=s;renderVoices();
  },'',s=>s==='clip'?'Reference audio clip':'Previously saved voice')));
  if(v.source==='saved'){
    const names=choices(G.definitions(info,'Drama3LoadVoice').voice)||[];
    card.append(labelFor('Saved voice',select(names,v.saved,s=>{v.saved=s;renderVoices();},'Choose a saved voice')));
    if(!names.includes(v.saved))card.append(el('p','small warn',v.saved?
      'This saved voice is missing. Reconnect the original or choose a replacement.':
      'Choose a voice explicitly. Click Recheck after saving a new one.'));
    return card;
  }
  const file=el('input');
  file.type='file';file.accept='audio/*,.wav,.mp3,.flac,.ogg,.m4a,.opus';
  file.setAttribute('aria-label','Upload Voice '+letter+' sample');
  file.onchange=()=>upload(i,file.files[0]);
  card.append(labelFor('Reference recording',file));
  card.append(el('div','filename',v.file?'Reference · '+v.file:'No clip uploaded'));
  if(v.file){
    try{
      const audio=el('audio');
      audio.controls=true;audio.preload='metadata';audio.src=S.clipURL(v.file);
      card.append(audio);
      S.waveform(card,audio.src,i);
    }catch(e){card.append(el('p','small warn',e.message));}
  }
  const mode=select(['auto','manual'],v.transcriptMode,x=>{
    v.transcriptMode=x;renderVoices();
  },'',s=>s==='auto'?'Transcribe automatically':'Type or edit transcript');
  card.append(labelFor('Reference transcript',mode));
  if(v.transcriptMode==='manual'){
    const words=el('textarea');
    words.placeholder='Exactly what is said in your reference clip…';words.value=v.transcript;
    words.oninput=()=>{v.transcript=words.value;save();};
    card.append(labelFor('Words spoken in the clip',words));
  }else{
    const languages=choices(G.definitions(info,'Qwen3ASRTranscribe').language)||['auto'];
    card.append(labelFor('Reference language',select(languages,v.language,x=>v.language=x)));
    const row=el('div','clip-row'),preview=button('Preview transcript',()=>previewVoice(i));
    preview.dataset.unavailable=String(!v.file||!connected||!info.PreviewAny||!info.Qwen3ASRLoader||!info.Qwen3ASRTranscribe);
    row.append(preview);card.append(row);
    if(v.file&&!info.PreviewAny)card.append(el('p','small muted','Preview requires PreviewAny. You can still type a transcript.'));
  }
  const keep=el('input');keep.type='checkbox';keep.checked=v.save;
  keep.onchange=()=>{v.save=keep.checked;save();};
  card.append(labelFor('Save encoded voice for later',keep));
  return card;
}
function renderVoices(){
  $('voices').replaceChildren(...Array.from({length:draft.count},(_,i)=>renderVoice(i)));
  $('voices').style.gridTemplateColumns=draft.count===1?'minmax(0,1fr)':'';
  for(const [i,id] of ['one','two'].entries()){
    $(id).classList.toggle('selected',draft.count===i+1);
    $(id).setAttribute('aria-pressed',String(draft.count===i+1));
  }
  $('insertB').hidden=draft.count===1;
  lineList();
}
function randomID(){
  if(crypto.randomUUID)return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
}
async function upload(index,file){
  if(!file||uploading||pending||busy)return;
  uploading=true;updateButtons();status('Uploading reference…','working');
  try{
    const form=new FormData();
    form.append('image',file,file.name);form.append('type','input');
    form.append('subfolder','drama3_studio/'+randomID());form.append('overwrite','false');
    const result=await api('/upload/image',{method:'POST',body:form});
    if(!result.name)throw Error('ComfyUI did not return an uploaded filename.');
    const v=draft.voices[index],path=[result.subfolder,result.name].filter(Boolean).join('/');
    S.clipURL(path);
    if(v.file&&v.file!==path){backup();v.transcript='';}
    v.file=path;save();
    status('Reference uploaded. Check the transcript before generating.','good');
  }catch(e){fail(e);}
  finally{uploading=false;renderVoices();}
}

const groups=[
  ['Drama3Loader','model',{model_name:'Drama 3 model',experts:'Expert placement',expert_cache_gb:'Expert cache in GB (0 = automatic)',pin_experts:'Pin experts in system memory',second_gpu:'Second GPU',split_layer:'GPU split layer'}],
  ['Drama3CodecLoader','codec',{codec_name:'Audio codec'}],
  ['Qwen3ASRLoader','asr',{model_name:'Transcription model',repo_id:'Transcription model',source:'ASR source',precision:'ASR precision',attention:'ASR attention',forced_aligner:'Forced aligner',local_model_path:'Local ASR path'}],
  ['Drama3Generate','generation',{temperature:'Temperature',top_p:'Top P',top_k:'Top K',max_frames:'Maximum frames per chunk',split_long_text:'Split long text',speakers:'Dialogue generation mode',voice_guidance:'Voice guidance'}]
];
function settings(){
  $('modelFields').replaceChildren();
  $('generationFields').replaceChildren();
  for(const [type,group,labels] of groups){
    const defs=G.definitions(info,type);
    const target=group==='generation'?$('generationFields'):$('modelFields');
    for(const [key,name] of Object.entries(labels)){
      const spec=defs[key];if(!spec)continue;
      const filters={model:G.isModel,asr:G.isASR,codec:G.isCodec};
      const accept=['model_name','codec_name'].includes(key)?filters[group]:null;
      const opts=choices(spec);
      let prev=draft[group][key];
      if(key==='max_frames'&&prev===0&&!G.autoFrames(info))prev=undefined;
      const initial=G.BASE[type]?.[key]??G.defaultValue(spec);
      let field;
      if(opts){
        const values=accept?opts.filter(accept):opts;
        const value=prev!==undefined&&prev!==''?prev:values.includes(initial)?initial:values[0]??'';
        draft[group][key]=value;
        field=select(values,value,x=>{draft[group][key]=x;availability();},'No compatible options');
      }else{
        const value=prev??initial;
        field=el('input');
        if(spec[0]==='BOOLEAN'){
          field.type='checkbox';field.checked=value===true;
        }else if(['INT','FLOAT'].includes(spec[0])){
          field.type='number';field.step=spec[0]==='INT'?'1':'any';
          for(const prop of ['min','max'])if(spec[1]?.[prop]!==undefined)field[prop]=spec[1][prop];
          field.value=value??0;
        }else{field.type='text';field.value=value??'';}
        const read=()=>field.type==='checkbox'?field.checked:field.type==='number'?field.valueAsNumber:field.value;
        draft[group][key]=read();
        field.oninput=()=>{draft[group][key]=read();save();};
      }
      field.dataset.key=key;
      target.append(labelFor(name+(key==='max_frames'&&G.autoFrames(info)?' (0 = auto)':''),field));
    }
  }
  const formats=G.formats(info);
  options($('audioFormat'),formats,draft.audioFormat,'No save nodes',x=>x.toUpperCase());
  $('audioFormat').onchange=()=>{
    draft.audioFormat=$('audioFormat').value;
    $('audioFormat').classList.remove('warn');availability();save();
  };
  const hints=[];
  if(G.definitions(info,'Drama3Loader').pin_experts)
    hints.push('Turn pinning off if locked RAM is scarce. The engine controls pinning independently of the startup flag.');
  if(G.definitions(info,'Drama3Generate').voice_guidance)
    hints.push('Guidance above zero requires pinned experts, one GPU and dialogue in Together or Hearing the line before mode.');
  $('hints').textContent=hints.join(' ');
}
function availability(){
  ready=false;
  if(!connected){updateButtons();return;}
  const required=['Drama3Loader','Drama3CodecLoader','Drama3Generate','Drama3Decode','LoadAudio','Drama3EncodeVoice'];
  const missing=required.filter(n=>!info[n]);
  const errors=[],notes=[];
  if(missing.length)errors.push('Missing nodes — '+missing.join(', ')+'. Install Drama3 and restart ComfyUI.');
  function available(type,key,name,accept){
    return accept(name)&&choices(G.definitions(info,type)[key])?.includes(name);
  }
  if(!available('Drama3Loader','model_name',draft.model.model_name,G.isModel))
    errors.push('Choose a compatible Drama 3 model under Settings. Check models/diffusion_models and click Recheck.');
  if(!available('Drama3CodecLoader','codec_name',draft.codec.codec_name,G.isCodec))
    errors.push('Choose a compatible Drama 3 codec. Check models/vae and click Recheck.');
  if(!G.formats(info).includes(draft.audioFormat))errors.push('Choose a supported output format or install the ComfyUI audio save nodes.');
  if(!info.Qwen3ASRLoader||!info.Qwen3ASRTranscribe||
     (G.definitions(info,'Qwen3ASRLoader').model_name&&!available('Qwen3ASRLoader','model_name',draft.asr.model_name,G.isASR)))
    notes.push('Automatic transcription needs a Qwen3-ASR model. Type the reference transcript to work without it.');
  ready=!errors.length;
  $('notice').textContent=[...errors,...notes].join('\n')||'Connected to ComfyUI. Check your settings and add voice samples.';
  $('notice').className=errors.length||notes.length?'notice':'notice good';
  updateButtons();
}
async function check(){
  if(checking||busy||uploading)return;
  checking=true;updateButtons();
  try{
    const data=await api('/object_info');
    if(!data||Array.isArray(data)||typeof data!=='object')throw Error('Invalid node list.');
    info=data;connected=true;
    // The in-memory draft is authoritative, even while the server is offline.
    settings();renderVoices();availability();save();
    $('connection').textContent='ComfyUI connected';$('dot').className='dot good';
  }catch(e){
    connected=ready=false;
    $('connection').textContent='ComfyUI unavailable';$('dot').className='dot bad';
    $('notice').className='notice';$('notice').textContent='Your draft is still editable. Restart ComfyUI and click Recheck. '+e.message;
  }finally{checking=false;updateButtons();}
}
function applyProject(data,keepBackup=true){
  const next=S.project(data);
  if(keepBackup)backup();
  draft=next;
  $('script').value=draft.text;
  $('prefix').value=draft.prefix;
  $('seed').value=draft.seed;
  $('randomSeed').checked=draft.randomSeed;
  $('shorten').checked=draft.shorten;
  $('batch').value=draft.batch;
  $('presetNote').textContent='Presets use installed weights and change memory and generation controls.';
  settings();renderVoices();availability();save();
}
function preset(id){
  const p=G.presets(info)[id];
  if(!p?.model.model_name)return fail(Error('Install a compatible Drama 3 model to use a preset.'));
  Object.assign(draft.model,p.model);
  Object.assign(draft.generation,p.generation);
  $('presetNote').textContent='Using '+p.model.model_name+' · Cache '+(p.model.expert_cache_gb||'auto')+
    (p.model.expert_cache_gb?' GB':'')+(p.model.pin_experts==null?'':' · Pinning '+(p.model.pin_experts?'on':'off'))+
    '. Review memory requirements before starting.';
  settings();availability();save();
}

function showFiles(take){
  const nodes=[];
  for(const file of take.files){
    const a=el('a','','↓ Download '+file.filename);
    a.href=S.viewURL(file);a.download=file.filename;
    const player=el('audio');player.controls=true;player.preload='metadata';player.src=a.href;
    nodes.push(player,a);
  }
  $('players').replaceChildren(...nodes);$('takeStatus').textContent='TAKE READY';
  $('outputTitle').textContent=take.line?'Line '+take.line+' is ready':'Your take is ready';
  $('outputHelp').textContent='Listen, download, or select A/B below.';
  lastDetails=take;$('downloadDetails').hidden=false;
}
function describe(t){
  return (t.line?'Line '+t.line:t.count===1?'Solo':'Dialogue')+' · Seed '+(t.seed??'unknown');
}
function compare(){
  const group=[];
  for(const [i,take] of pair.entries()){
    if(!take)continue;
    const box=el('div','pair-slot');
    box.append(el('strong','',i?'B':'A'),el('small','',describe(take)));
    const audio=el('audio');
    audio.controls=true;audio.preload='metadata';audio.src=S.viewURL(take.files[0]);
    audio.onplay=()=>document.querySelectorAll('#pair audio,#players audio').forEach(a=>{if(a!==audio)a.pause();});
    box.append(audio);group.push(box);
  }
  $('pair').replaceChildren(...(group.length?group:[el('p','small muted','Choose A and B from recent takes.')]));
}
function recent(){
  if(!takes.length)return;
  $('takes').replaceChildren(...takes.map(t=>{
    const row=el('div','take');
    const tools=el('div','take-options');
    tools.append(button('Listen',()=>showFiles(t),''));
    for(const [i,letter] of ['A','B'].entries()){
      const b=button(letter,()=>{pair[i]=t;compare();recent();},'');
      b.title='Compare as '+letter;
      b.setAttribute('aria-pressed',String(pair[i]===t));
      tools.append(b);
    }
    const time=new Date(t.time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
    row.append(el('div','',time+' · '+t.files[0].filename),el('small','',describe(t)),tools);
    return row;
  }));
}
function complete(job,history){
  if(job.preview!==undefined){
    const output=history.outputs?.['14']?.text;
    const words=Array.isArray(output)?output.join('\n'):output;
    if(typeof words!=='string'||!words.trim())throw Error('Preview returned no text. Type the transcript manually.');
    const v=draft.voices[job.preview];
    if(!v||v.file!==job.file||v.source!=='clip'||v.transcript!==job.previous){
      download('Drama3-Transcript.json',{transcript:words});
      status('Reference changed. The preview was exported separately.','good');return;
    }
    backup();v.transcript=words.trim();v.transcriptMode='manual';
    renderVoices();save();$('takeStatus').textContent='TRANSCRIBED';
    status('Check and edit the transcript before generating.','good');
    $('voice'+job.preview)?.querySelector('textarea')?.focus();
    return;
  }
  const files=S.filesFrom(history);
  if(!files.length)throw Error('No audio returned. Check the ComfyUI output folder.');
  const t={files,time:new Date().toISOString(),id:job.id,count:job.settings.count,
    seed:job.settings.seed,line:job.settings.line};
  showFiles(t);
  lastDetails={...job,...t,history};
  takes=[t,...takes.filter(k=>k.id!==job.id)].slice(0,12);
  store(TAKES,takes);recent();status('Recording complete. Audio saved in ComfyUI/output.','good');
}

// Submit one job at a time. Persist intent before POST, then replace it with
// the exact returned prompt_id. Never replay a POST after a network failure.
function remember(job){pending=job;store(PENDING,job);}
async function submit(graph,meta){
  const base={...meta,time:new Date().toISOString()};
  remember({...base,submitting:true});
  status('Submitting to ComfyUI…','working');
  try{
    const accepted=await api('/prompt',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({prompt:graph,client_id:randomID()})});
    if(!accepted.prompt_id)throw Error('Missing job ID.');
    remember({...base,id:accepted.prompt_id});
  }catch(e){
    if(e.rejected){remember(null);throw e;}
    throw Error('The submission response was lost. Check the ComfyUI queue before another submission.');
  }
}
async function monitor(job){
  let absent=0;
  while(true){
    const history=(await api('/history/'+encodeURIComponent(job.id)))[job.id];
    if(history){
      const error=(history.status?.messages||[]).find(m=>['execution_error','execution_interrupted'].includes(m[0]));
      if(error||history.status?.status_str==='error'){
        remember(null);
        const ex=Error(error?.[1]?.exception_message||'ComfyUI stopped the job. Check the console.');
        ex.details=JSON.stringify(history.status,null,2);throw ex;
      }
      if(history.status?.completed||history.status?.status_str==='success'){
        remember(null);complete(job,history);return;
      }
    }
    const q=await api('/queue');
    const active=(q.queue_running||[]).some(item=>item[1]===job.id);
    const waiting=(q.queue_pending||[]).some(item=>item[1]===job.id);
    if(active||waiting){
      const part=job.total>1?'Take '+job.ordinal+' of '+job.total+' · ':'';
      status(part+(active?'Running in ComfyUI…':'Waiting in the ComfyUI queue…'),'working');
      $('takeStatus').textContent=active?'RUNNING':'QUEUED';absent=0;
    }else if(++absent>=4){
      remember(null);
      throw Error('Job absent from queue and history. Check the output folder before submitting again.');
    }
    await new Promise(resolve=>setTimeout(resolve,1800));
  }
}
async function perform(fn){
  if(busy||checking||uploading)return;
  busy=true;stopBatch=false;$('errorDetails').hidden=true;updateButtons();
  try{await fn();}
  catch(e){
    $('takeStatus').textContent=pending?'CHECK JOB':'FAILED';
    if(pending?.id)status('Connection lost. Resume checking the submitted take.','bad');
    else fail(e);
  }finally{busy=false;$('stop').hidden=true;updateButtons();}
}
async function requireRecording(v){
  const url=S.clipURL(v.file);
  // Do not infer availability from the browser's cached waveform.
  const response=await fetch(url,{cache:'no-store',headers:{Range:'bytes=0-0'},signal:AbortSignal.timeout(15000)});
  await response.body?.cancel();
  if(!response.ok)throw Error('Cannot read the reference for '+v.name+'. Restore the file or upload a new recording.');
}
function previewVoice(index){
  if(pending)return;
  return perform(async()=>{
    const voice=draft.voices[index];
    const graph=G.compilePreview(voice,draft.asr,info);
    await requireRecording(voice);
    await submit(graph,{preview:index,file:voice.file,previous:voice.transcript});
    await monitor(pending);
  });
}
function generate(line=null){
  if(!ready||pending)return;
  return perform(async()=>{
    const base=structuredClone(draft);
    if(!$('seed').value&&!base.randomSeed)throw Error('Enter a fixed seed or choose a new seed for each take.');
    if(line!==null&&G.definitions(info,'Drama3Generate').voice_guidance&&base.generation.voice_guidance>0)
      throw Error('Turn off dialogue guidance for a single line, or generate the full dialogue.');
    const all=Array.from({length:base.batch},(_,i)=>{
      const settings=S.take(base,line,i);
      return {settings,graph:G.compile(settings,info)};
    });
    await Promise.all(base.voices.slice(0,base.count).filter(v=>v.source==='clip').map(requireRecording));
    $('stop').hidden=all.length===1;
    for(const [i,{settings,graph}] of all.entries()){
      if(stopBatch)break;
      if(base.randomSeed&&draft.randomSeed){draft.seed=settings.seed;$('seed').value=draft.seed;save();}
      await submit(graph,{settings,ordinal:i+1,total:all.length});
      await monitor(pending);
    }
  });
}
function resume(){
  if(!pending)return;
  return perform(async()=>{
    if(pending.id){await monitor(pending);return;}
    const q=await api('/queue');
    if(!Array.isArray(q.queue_running)||!Array.isArray(q.queue_pending))throw Error('Could not confirm queue state.');
    if(q.queue_running.length+q.queue_pending.length){
      status('ComfyUI still has active jobs. Wait for the queue to clear before retrying.','bad');return;
    }
    remember(null);$('takeStatus').textContent='CHECK OUTPUT';
    status('Queue empty. Check your output folder for a completed job before retrying.');
  });
}

$('generate').onclick=()=>generate();
$('generateLine').onclick=()=>generate(Number($('line').value));
$('resume').onclick=resume;
$('stop').onclick=()=>{stopBatch=true;$('stop').hidden=true;status('Stopping after this take.','working');};
$('check').onclick=check;
$('one').onclick=()=>{draft.count=1;renderVoices();save();};
$('two').onclick=()=>{draft.count=2;renderVoices();save();};
$('script').oninput=()=>{draft.text=$('script').value;lineList();save();};
$('example').onclick=()=>{backup();draft.count=2;draft.text=example;$('script').value=example;renderVoices();save();};
for(const id of ['seed','randomSeed','shorten','prefix','batch']){
  const field=$(id);
  field.oninput=()=>{
    draft[id]=field.type==='checkbox'?field.checked:id==='seed'||id==='batch'?Number(field.value):field.value;
    save();
  };
}
for(const b of document.querySelectorAll('[data-insert]'))b.onclick=()=>{
  const t=$('script');
  t.setRangeText(b.dataset.insert,t.selectionStart,t.selectionEnd,'end');t.focus();t.oninput();
};
for(const b of document.querySelectorAll('[data-preset]'))b.onclick=()=>preset(b.dataset.preset);
$('saveProject').onclick=()=>download('Drama3-Audio-Project.json',draft);
$('openProject').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
    if(file.size>4*1024*1024)throw Error('Project exceeds 4 MiB.');
    const data=JSON.parse(await file.text());
    if(busy||uploading||pending)throw Error('Finish the current job before opening a project.');
    applyProject(data);
    status('Project opened. Check references before generating.','good');
  }catch(e){fail(e);}
  finally{$('openProject').value='';}
};
$('restore').onclick=()=>{
  try{applyProject(readStore(BACKUP,null));status('Backup restored. Restore again to undo.','good');}
  catch(e){fail(e);}
};
$('clearPair').onclick=()=>{pair=[null,null];compare();recent();};
$('downloadDetails').onclick=()=>download('Drama3-Take-Details.json',lastDetails);
$('diagnostics').onclick=()=>download('Drama3-Diagnostics.json',S.report(info,connected,pending));
const saved=readStore(KEY,null);
if(saved){
  try{draft=S.project(saved);if(!readStore(BACKUP,null))store(BACKUP,draft);}
  catch{store(KEY+'-unreadable',saved);status('Stored project could not be restored. Open a saved JSON project.','bad');}
}
applyProject(draft,false);recent();
check().then(()=>{
  if(pending?.id)resume();
  else if(pending){status('A previous submission needs checking before another take.','bad');updateButtons();}
});
