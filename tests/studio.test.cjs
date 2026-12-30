'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const G=require('../web/graph.js');
const S=require('../web/studio.js');
const {modern,current,settings}=require('./fixtures.cjs');
const original=()=>({...settings(),format:'drama3-audio-studio',version:1,randomSeed:false});
test('legacy project preserves speaker slots, transcript language and seed',()=>{
  const s=S.project(original());
  assert.deepEqual(s.voices.map(v=>v.name),['Voice A','Voice B']);
  assert.equal(s.batch,1);
  assert.equal(s.voices[0].file,'studio/a.wav');
  assert.equal(s.seed,12);
  assert.equal(s.audioFormat,'flac');
  assert.equal(G.compile(s,current())['33'].class_type,'SaveAudio');
});
test('reject corrupt and future projects before replacing a draft',()=>{
  for(const bad of [null,{format:'other'}, {version:2},{count:4},{voices:[{}]},{voices:[null,{}]},{text:[]}])
    assert.throws(()=>S.project(bad?{...original(),...bad}:bad));
});
test('only scalar settings survive import',()=>{
  const s=S.project({...original(),model:{model_name:['9',0],pin_experts:false}});
  assert.deepEqual(s.model,{pin_experts:false});
});
test('line generation keeps speaker tags, original line indexes and full draft',()=>{
  const s=S.project(original());
  s.voices[1].name='Guest';
  s.text='<|speaker:0|> Hello.\n\n<|speaker:1|> Hi!';
  assert.match(S.lines(s)[1].label,/3 · Guest/);
  const request=S.take(s,2,0);
  assert.equal(request.line,3);
  assert.equal(request.text,'<|speaker:1|> Hi!');
  assert.equal(G.compile(request,modern())['30'].inputs.text,request.text);
  assert.throws(()=>S.take(s,1,0));
  assert.equal(s.text.split('\n').length,3);
});
test('batch increments fixed seeds without mutating settings or re-saving voices',()=>{
  const s=S.project(original());
  s.voices[0].save=true;
  assert.deepEqual([0,1,2,3].map(n=>S.take(s,null,n).seed),[12,13,14,15]);
  assert.equal(S.take(s,null,1).voices[0].save,false);
  assert.equal(s.voices[0].save,true);
  s.seed=Number.MAX_SAFE_INTEGER;
  assert.throws(()=>S.take(s,null,1));
  s.randomSeed=true;
  assert.ok(Number.isSafeInteger(S.take(s,null,1).seed));
});
test('reject unsafe relative filenames and prefixes',()=>{
  const s=S.project(original());
  for(const name of ['../abc','C:\\test.wav','/home/user/clip.wav','x/../abc','x//a']){
    assert.throws(()=>S.clipURL(name));
    assert.throws(()=>S.take({...s,prefix:name},null,0));
  }
  assert.equal(S.clipURL('test folder\\recording 1.wav'),'/view?filename=recording+1.wav&subfolder=test+folder&type=input');
});
test('peak envelope covers polarity, short buffers and trailing samples',()=>{
  assert.deepEqual([...S.peaks([0,-1,.25,.5],2)],[1,.5]);
  assert.deepEqual([...S.peaks([-.5],2)],[.5,0]);
});
test('deduplicate files but keep different output directories',()=>{
  const first={filename:'x.flac',subfolder:'one'};
  const h={outputs:{33:{audio:[first]},34:{audios:[first,{...first,subfolder:'two'}]}}};
  assert.deepEqual(S.filesFrom(h).map(x=>x.subfolder),['one','two']);
});
test('diagnostic export only contains public capabilities and no private settings',()=>{
  const s=modern();
  s.Drama3LoadVoice.input.required.voice[0].push('private.safetensors');
  const report=S.report(s,true,{settings:original()});
  assert.deepEqual(report.formats,['flac','mp3','opus']);
  assert.doesNotMatch(JSON.stringify(report),/safetensors|Hello|wav|seed|private/i);
  assert.deepEqual(S.report({},false,null).formats,[]);
});
