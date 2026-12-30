const {test}=require('node:test'),assert=require('node:assert/strict');
const {compile}=require('../web/graph.js');
const {current,settings,node,spec}=require('./fixtures.cjs');
test('two voices retain the original node IDs, socket slots, defaults and audio save chain',()=>{const g=compile(settings(),current());assert.deepEqual(g['30'].inputs['voices.voice0'],['12',0]);assert.deepEqual(g['30'].inputs['voices.voice1'],['22',0]);assert.deepEqual(g['31'].inputs.codes,['30',0]);assert.deepEqual(g['33'].inputs.audio,['31',0]);assert.equal(g['30'].inputs.temperature,1);assert.equal(g['30'].inputs.top_k,0);assert.equal(g['30'].inputs.voices,undefined);assert.equal(g['13'],undefined);});
test('current ASR uses model_name and max_new_tokens, with no legacy fields',()=>{const g=compile(settings(),current());assert.equal(g['4'].inputs.model_name,'qwen3_asr_0.6b_bf16.safetensors');assert.equal(g['4'].inputs.repo_id,undefined);assert.equal(g['11'].inputs.max_new_tokens,4096);assert.equal(g['11'].inputs.return_timestamps,undefined);});
test('legacy ASR schema gets a boolean instead of the uploaded workflow’s erroneous 4096',()=>{const info=current();info.Qwen3ASRLoader=node({repo_id:spec(['Qwen/Qwen3-ASR-0.6B']),source:spec(['HuggingFace']),precision:spec(['bf16']),attention:spec(['auto']),forced_aligner:spec(['None']),local_model_path:spec('STRING','')});delete info.Qwen3ASRTranscribe.input.required.max_new_tokens;info.Qwen3ASRTranscribe.input.required.return_timestamps=spec('BOOLEAN',false);const g=compile(settings(),info);assert.equal(g['11'].inputs.return_timestamps,false);assert.equal(g['4'].inputs.repo_id,'Qwen/Qwen3-ASR-0.6B');});
test('manual solo prunes Voice B and all ASR dependencies',()=>{const s=settings();s.count=1;s.text='Hello.';s.voices[0].transcriptMode='manual';s.voices[0].transcript='My sample.';const info=current();delete info.Qwen3ASRLoader;delete info.Qwen3ASRTranscribe;const g=compile(s,info);assert.equal(g['4'],undefined);assert.equal(g['20'],undefined);assert.equal(g['30'].inputs['voices.voice1'],undefined);assert.equal(g['12'].inputs.transcript,'My sample.');});
test('mixed transcripts create ASR only for the automatic reference',()=>{const s=settings();s.voices[0].transcriptMode='manual';s.voices[0].transcript='Sample';const g=compile(s,current());assert.equal(g['11'],undefined);assert.equal(g['21'].class_type,'Qwen3ASRTranscribe');});
test('saved voices bypass clip encoding and ASR',()=>{const s=settings();s.voices.forEach((v,i)=>{v.source='saved';v.saved=i?'voice_b_00001.safetensors':'voice_a_00001.safetensors';});const g=compile(s,current());assert.equal(g['12'].class_type,'Drama3LoadVoice');assert.equal(g['22'].class_type,'Drama3LoadVoice');assert.equal(g['10'],undefined);assert.equal(g['4'],undefined);});
test('opt-in save voice adds only the requested output',()=>{const s=settings();s.voices[0].save=true;const g=compile(s,current());assert.equal(g['13'].class_type,'Drama3SaveVoice');assert.equal(g['23'],undefined);});
test('rejects missing reference and empty transcript',()=>{const s=settings();s.voices[0].file='';assert.throws(()=>compile(s,current()),/Upload a reference/);s.voices[0].file='a.wav';s.voices[0].transcriptMode='manual';assert.throws(()=>compile(s,current()),/exact reference transcript/);});
test('rejects wrong speaker IDs and untagged dialogue',()=>{const s=settings();s.text='<|speaker:2|> Hey';assert.throws(()=>compile(s,current()),/not enabled/);s.text='Hello';assert.throws(()=>compile(s,current()),/Start each/);});
test('rejects mismatched speaker IDs in manual reference transcripts',()=>{const s=settings();s.voices[0].transcriptMode='manual';s.voices[0].transcript='<|speaker:1|> Hi';assert.throws(()=>compile(s,current()),/does not match/);});
test('rejects changed required socket rather than silently submitting a broken graph',()=>{const info=current();info.Drama3Generate.input.required.new_socket=spec('NEW_MODEL');assert.throws(()=>compile(settings(),info),/unsupported required input/);});
test('rejects invalid sampler values and unsafe seeds',()=>{const s=settings();s.generation.temperature=3;assert.throws(()=>compile(s,current()),/allowed range/);s.generation.temperature=1;s.seed=2**54;assert.throws(()=>compile(s,current()),/valid int/);});
test('new COMBO schema can supply options in metadata',()=>{const info=current();info.Drama3Loader.input.required.model_name=['COMBO',{options:['drama3_w4a8experts_bf16.safetensors']}];assert.equal(compile(settings(),info)['2'].inputs.model_name,'drama3_w4a8experts_bf16.safetensors');});

const {formats, isASR, isModel, isCodec, autoFrames, presets, compilePreview} = require('../web/graph.js');
const {modern} = require('./fixtures.cjs');

test('automatic frame selection follows the loaded generation schema', () => {
  assert.equal(autoFrames(modern()), true);
  assert.equal(compile(settings(), modern())[30].inputs.max_frames, 0);
  assert.equal(autoFrames(current()), false);
  assert.equal(compile(settings(), current())[30].inputs.max_frames, 600);
  assert.throws(() => compile({...settings(), generation: {max_frames: 0}}, current()), /range/);
});

test('three presets choose supported files, placement, pinning and cache size', () => {
  const info = modern();
  const p = presets(info);
  for (const [key, preferred] of [['low','w4a8'], ['balanced','w6a8'], ['quality','fp8']]) {
    const g = compile({...settings(), ...p[key]}, info);
    assert.equal(g[2].inputs.model_name, 'drama3_' + preferred + 'experts_bf16.safetensors');
    assert.equal(g[2].inputs.pin_experts, key !== 'low');
    assert.equal(g[2].inputs.expert_cache_gb, key === 'low' ? 1 : 0);
    assert.equal(g[2].inputs.experts, 'in RAM');
    assert.equal(g[30].inputs.max_frames, 0);
    assert.equal(g[30].inputs.voice_guidance, 0);
  }
  info.Drama3Loader.input.required.pin_experts[1].default = false;
  assert.equal(presets(info).quality.model.pin_experts, false);
});

test('presets adapt to absent inputs and never select unrelated model files', () => {
  const info = current();
  const legacy = presets(info).quality;
  assert.equal(legacy.model.model_name, 'drama3_w4a8experts_bf16.safetensors');
  assert.equal(legacy.generation.max_frames, 600);
  assert.ok(!Object.hasOwn(legacy.model, 'pin_experts'));
  assert.ok(!Object.hasOwn(legacy.generation, 'voice_guidance'));
  info.Drama3Loader.input.required.model_name[0] = ['unrelated.safetensors'];
  assert.equal(presets(info).balanced.model.model_name, '');
  assert.throws(() => compile(settings(), info), /Drama 3 model/);
});

test('recognize official weights in subfolders, never an unrelated model or codec', () => {
  assert.ok(isModel('subfolder/drama3_int8experts_bf16.safetensors'));
  assert.ok(isModel('nested\\drama3_w6a8experts_bf16.safetensors'));
  assert.ok(isCodec('nested/drama3_codec.safetensors'));
  assert.ok(!isModel('drama3/unrelated.safetensors'));
  assert.ok(!isCodec('drama3_w4a8experts_bf16.safetensors'));
  const info = modern();
  const options = info.Drama3Loader.input.required.model_name[1].options;
  assert.throws(() => compile({...settings(), model: {model_name: options[0]}}, info), /Drama 3 model/);
  assert.throws(() => compile({...settings(), model: {model_name: ''}}, info), /Drama 3 model/);
  info.Drama3CodecLoader.input.required.codec_name[0] = ['vae.safetensors'];
  assert.throws(() => compile(settings(), info), /Drama 3 codec/);
});

test('a project with a missing voice or selected weight fails instead of substituting a different file', () => {
  const s = settings();
  s.voices[1] = {source: 'saved', saved: 'old.safetensors'};
  assert.throws(() => compile(s, modern()), /saved voice/);
  assert.throws(() => compile({...settings(), model: {model_name:'drama3_fp8experts_bf16.safetensors'}}, current()), /Drama 3 model/);
  assert.throws(() => compile({...settings(), codec: {codec_name:'missing/drama3_codec.safetensors'}}, current()), /Drama 3 codec/);
});

test('full synthesis and preview both reject forced alignment as speech recognition', () => {
  const s = settings(), info = modern();
  const name = info.Qwen3ASRLoader.input.required.model_name[0][0];
  assert.equal(isASR(name), false);
  assert.ok(isASR('asr/qwen3_asr_1.7b_bf16.safetensors'));
  assert.ok(isASR('Qwen/Qwen3-ASR-0.6B'));
  assert.equal(compilePreview(s.voices[0], {}, info)[4].inputs.model_name, s.asr.model_name);
  s.asr.model_name = name;
  assert.throws(() => compile(s, info), /ForcedAligner/);
  assert.throws(() => compilePreview(s.voices[0], s.asr, info), /ForcedAligner/);
  info.Qwen3ASRLoader.input.required.model_name[0].pop();
  assert.throws(() => compilePreview(s.voices[0], {}, info), /Qwen3-ASR/);
});

test('preview loads and transcribes only the requested reference and returns text via PreviewAny', () => {
  const s = settings(), info = modern();
  delete info.Drama3Loader;
  delete info.Drama3Generate;
  const g = compilePreview({...s.voices[1], language: 'English'}, s.asr, info);
  assert.deepEqual(Object.keys(g), ['4', '10', '11', '14']);
  assert.equal(g[10].inputs.audio, s.voices[1].file);
  assert.equal(g[11].inputs.language, 'English');
  assert.deepEqual(g[11].inputs.audio, ['10', 0]);
  assert.deepEqual(g[11].inputs.model, ['4', 0]);
  assert.deepEqual(g[14], {class_type: 'PreviewAny', inputs: {source: ['11', 0]}});
  assert.throws(() => compilePreview({}, s.asr, info), /Upload/);
  assert.throws(() => compilePreview({...s.voices[0], source: 'saved'}, s.asr, info), /Upload/);
  assert.throws(() => compilePreview(s.voices[0], s.asr, current()), /PreviewAny/);
});

test('guided dialogue accepts both compatible speaker modes and validates settings', () => {
  const s = settings();
  s.model = {pin_experts: true};
  for (const speakers of ['together', 'one take per line, hearing the line before']) {
    s.generation = {voice_guidance: 1, speakers};
    assert.equal(compile(s, modern())[30].inputs.voice_guidance, 1);
  }
  const legacy = {...s, generation: {voice_guidance: 1, speakers: 'one take per line'}};
  const g = compile(legacy, current());
  assert.ok(!Object.hasOwn(g[30].inputs, 'voice_guidance'));
  assert.ok(!Object.hasOwn(g[2].inputs, 'pin_experts'));
  s.model.pin_experts = false;
  assert.throws(() => compile(s, modern()), /pinned experts/);
  s.model = {pin_experts: true, second_gpu: 'cuda:1'};
  assert.throws(() => compile(s, modern()), /one GPU/);
  s.model = {pin_experts: true};
  s.generation.voice_guidance = 3.5;
  assert.throws(() => compile(s, modern()), /allowed range/);
  s.generation = {voice_guidance: 1, speakers: 'one take per line'};
  assert.throws(() => compile(s, modern()), /requires dialogue/);
});

test('single dialogue line keeps speaker 1 in slot 1 and does not add unrequested voice saves', () => {
  const s = settings();
  s.voices.forEach(v => v.save = true);
  const g = compile({...s, line: 4, text: '<|speaker:1|> Another take.'}, modern());
  assert.equal(g[30].inputs.text, '<|speaker:1|> Another take.');
  assert.deepEqual(g[30].inputs['voices.voice1'], ['22', 0]);
  assert.ok(!g[13]);
  assert.equal(g[23].class_type, 'Drama3SaveVoice');
});

test('advanced save uses the server dynamic quality defaults, flac has no quality input', () => {
  const info = modern();
  assert.deepEqual(formats(info), ['flac', 'mp3', 'opus']);
  delete info.SaveAudio;
  for (const [format, quality] of [['flac',undefined], ['mp3','V0'], ['opus','128k']]) {
    const out = compile({...settings(), audioFormat: format, prefix: 'drama3/test'}, info)[33];
    assert.equal(out.class_type, 'SaveAudioAdvanced');
    assert.deepEqual(out.inputs, {audio: ['31', 0], filename_prefix: 'drama3/test', format,
      ...(quality ? {'format.quality': quality} : {})});
  }
  assert.throws(() => compile({...settings(), audioFormat: 'wav'}, info), /audio format/);
});

test('legacy save nodes are only offered for available formats', () => {
  const info = current();
  assert.deepEqual(formats(info), ['flac']);
  assert.throws(() => compile({...settings(), audioFormat: 'mp3'}, info), /audio format/);
  for (const [audioFormat, type] of [['mp3', 'SaveAudioMP3'], ['opus', 'SaveAudioOpus']]) {
    info[type] = node({...info.SaveAudio.input.required, quality: spec(['128k', '320k'], '128k')});
    const out = compile({...settings(), audioFormat}, info)[33];
    assert.equal(out.class_type, type);
    assert.equal(out.inputs.quality, '128k');
    assert.ok(!Object.hasOwn(out.inputs, 'format'));
  }
  assert.deepEqual(formats({}), []);
});

test('current canvas uses native widgets and all links agree in both directions', () => {
  const canvas = require('../examples/Drama3-Current.workflow.json');
  const nodes = Object.fromEntries(canvas.nodes.map(n => [n.id, n]));
  assert.equal(nodes[4].widgets_values_named.model_name, settings().asr.model_name);
  assert.equal(nodes[30].widgets_values_named.max_frames, 0);
  assert.equal(nodes[30].widgets_values_named.voice_guidance, 0);
  assert.equal(nodes[2].widgets_values_named.pin_experts, false);
  assert.equal(nodes[33].type, 'SaveAudioAdvanced');
  assert.equal(nodes[33].widgets_values_named.format, 'flac');
  for (const id of [11, 21]) {
    assert.equal(nodes[id].widgets_values_named.max_new_tokens, 4096);
    assert.equal(nodes[id].outputs.length, 2);
  }
  const links = new Set();
  for (const [link, from, out, to, input, type] of canvas.links) {
    assert.ok(!links.has(link));
    links.add(link);
    assert.equal(nodes[from].outputs[out].type, type);
    assert.ok(nodes[from].outputs[out].links.includes(link));
    assert.equal(nodes[to].inputs[input].type, type);
    assert.equal(nodes[to].inputs[input].link, link);
  }
  for (const n of canvas.nodes) {
    for (const slot of n.inputs) if (slot.link != null) assert.ok(links.has(slot.link));
    for (const slot of n.outputs) for (const id of slot.links || []) assert.ok(links.has(id));
  }
});
