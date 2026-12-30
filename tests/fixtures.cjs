const spec=(type,defaultValue,extra={})=>[type,defaultValue===undefined?extra:{default:defaultValue,...extra}];
const node=required=>({input:{required}});
const schema={
Drama3Loader:node({model_name:spec(['drama3_w4a8experts_bf16.safetensors']),experts:spec(['in RAM','in VRAM'],'in RAM'),expert_cache_gb:spec('FLOAT',0,{min:0,max:256}),second_gpu:spec(['none','cuda:1'],'none'),split_layer:spec('INT',0,{min:0,max:39})}),
Drama3CodecLoader:node({codec_name:spec(['drama3_codec.safetensors'])}),
Qwen3ASRLoader:node({model_name:spec(['qwen3_asr_0.6b_bf16.safetensors'])}),
Qwen3ASRTranscribe:node({model:spec('QWEN3_ASR_MODEL'),audio:spec('AUDIO'),language:spec(['auto','English'],'auto'),context:spec('STRING',''),max_new_tokens:spec('INT',4096,{min:1,max:32768})}),
LoadAudio:node({audio:spec(['placeholder.wav'])}),
Drama3EncodeVoice:node({codec:spec('DRAMA3_CODEC'),audio:spec('AUDIO'),transcript:spec('STRING','')}),
Drama3SaveVoice:node({voice:spec('DRAMA3_VOICE'),name:spec('STRING','voice')}),
Drama3LoadVoice:node({voice:spec(['voice_a_00001.safetensors','voice_b_00001.safetensors'])}),
Drama3Generate:node({model:spec('DRAMA3_MODEL'),text:spec('STRING',''),voices:spec('AUTOGROW'),seed:spec('INT',0,{min:0}),temperature:spec('FLOAT',1,{min:0,max:2}),top_p:spec('FLOAT',.9,{min:.05,max:1}),top_k:spec('INT',0,{min:0,max:4096}),max_frames:spec('INT',600,{min:1,max:8192}),split_long_text:spec('BOOLEAN',true),speakers:spec(['one take per line','one take per speaker','together'],'one take per line')}),
Drama3Decode:node({codec:spec('DRAMA3_CODEC'),codes:spec('DRAMA3_CODES'),shorten_long_pauses:spec('BOOLEAN',true)}),
SaveAudio:node({audio:spec('AUDIO'),filename_prefix:spec('STRING','audio/ComfyUI')})
};
// LoadAudio filenames are runtime values: ComfyUI accepts uploaded inputs through its audio validation.
function current(){const s=structuredClone(schema);return s;}
function settings(){return {count:2,text:'<|speaker:0|> Hello.\n<|speaker:1|> Hi!',seed:12,shorten:true,voices:[{source:'clip',file:'studio/a.wav',transcriptMode:'auto',language:'auto'},{source:'clip',file:'studio/b.wav',transcriptMode:'auto',language:'auto'}],asr:{model_name:'qwen3_asr_0.6b_bf16.safetensors'},generation:{}};}
module.exports={current,settings,node,spec};

// Current native Drama 3 schemas with the nested save options from ComfyUI.
function modern() {
  const s = current();
  const model = s.Drama3Loader.input.required;
  model.model_name = ['COMBO', {options: [
    'some_unrelated_model.safetensors', 'drama3_fp8experts_bf16.safetensors',
    'drama3_int8experts_bf16.safetensors', 'drama3_w6a8experts_bf16.safetensors',
    'drama3_w4a8experts_bf16.safetensors'
  ]}];
  model.pin_experts = spec('BOOLEAN', true);
  const gen = s.Drama3Generate.input.required;
  gen.max_frames = spec('INT', 0, {min: 0, max: 8192});
  gen.voice_guidance = spec('FLOAT', 0, {min: 0, max: 3, step: 0.25});
  gen.speakers[0].push('one take per line, hearing the line before');
  s.Qwen3ASRLoader.input.required.model_name[0].unshift('qwen3_forced_aligner_0.6b_bf16.safetensors');
  s.PreviewAny = node({source: spec('*')});
  const option = (key, required) => ({key, inputs: {required}});
  s.SaveAudioAdvanced = node({
    ...s.SaveAudio.input.required,
    format: ['COMFY_DYNAMICCOMBO_V3', {options: [
      option('flac', {}),
      option('mp3', {quality: ['COMBO', {options: ['V0', '128k', '320k'], default: 'V0'}]}),
      option('opus', {quality: ['COMBO', {options: ['64k', '96k', '128k', '192k', '320k'], default: '128k'}]})
    ]}]
  });
  return s;
}
module.exports.modern = modern;
