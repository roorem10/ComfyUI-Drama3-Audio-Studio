/* Pure workflow compiler. Uses only the schemas reported by this ComfyUI server.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function (root) {
'use strict';

const BASE = {
  Drama3Loader: {model_name: 'drama3_w4a8experts_bf16.safetensors', experts: 'in RAM',
    expert_cache_gb: 0, second_gpu: 'none', split_layer: 0},
  Drama3CodecLoader: {codec_name: 'drama3_codec.safetensors'},
  Qwen3ASRLoader: {repo_id: 'Qwen/Qwen3-ASR-0.6B', source: 'HuggingFace', precision: 'bf16',
    attention: 'auto', forced_aligner: 'None', local_model_path: ''},
  Qwen3ASRTranscribe: {language: 'auto', context: '', max_new_tokens: 4096, return_timestamps: false},
  Drama3Generate: {temperature: 1, top_p: 0.9, top_k: 0, split_long_text: true, speakers: 'one take per line'},
  Drama3Decode: {shorten_long_pauses: true},
  SaveAudio: {filename_prefix: 'drama3/dialogue'}
};
const SAVE = {flac: 'SaveAudio', mp3: 'SaveAudioMP3', opus: 'SaveAudioOpus'};
const GUIDED = ['one take per line, hearing the line before', 'together'];

function definitions(info, type) {
  const inputs = info?.[type]?.input;
  return {...inputs?.required, ...inputs?.optional};
}
function choices(spec) {
  return Array.isArray(spec?.[0]) ? spec[0] : spec?.[1]?.options;
}
function defaultValue(spec) {
  if (!Array.isArray(spec)) return undefined;
  if (Object.hasOwn(spec[1] || {}, 'default')) return spec[1].default;
  const first = choices(spec)?.[0];
  if (first !== undefined) return first?.key ?? first;
  return spec[0] === 'BOOLEAN' ? false : undefined;
}

// The model folders are shared with unrelated diffusion models, VAEs and aligners.
// Match known release filenames, including in Windows or Unix subdirectories.
const leaf = name => typeof name === 'string' ? name.split(/[\\/]/).pop() : '';
const isModel = name => /^drama3_(?:w4a8|w6a8|int8|fp8)experts_bf16\.safetensors$/i.test(leaf(name));
const isCodec = name => /^drama3_codec\.safetensors$/i.test(leaf(name));
const isASR = name => /^qwen3[-_]asr[-_](?:0\.6|1\.7)b(?:[-_]bf16)?(?:\.safetensors)?$/i.test(leaf(name));

function autoFrames(info) {
  return definitions(info, 'Drama3Generate').max_frames?.[1]?.min === 0;
}
function presets(info) {
  const loader = definitions(info, 'Drama3Loader');
  const gen = definitions(info, 'Drama3Generate');
  const files = (choices(loader.model_name) || []).filter(isModel);
  const pick = (obj, defs) => Object.fromEntries(Object.entries(obj).filter(([key]) => defs[key]));
  function make(order, lowMemory = false) {
    const file = order.map(tag => files.find(f => leaf(f).toLowerCase().startsWith('drama3_' + tag))).find(Boolean);
    return {
      model: pick({model_name: file || '', experts: 'in RAM', expert_cache_gb: lowMemory ? 1 : 0,
        second_gpu: 'none', split_layer: 0, pin_experts: !lowMemory && !!defaultValue(loader.pin_experts)}, loader),
      generation: pick({...BASE.Drama3Generate, max_frames: autoFrames(info) ? 0 : 600, voice_guidance: 0}, gen)
    };
  }
  return {
    low: make(['w4a8', 'w6a8', 'int8', 'fp8'], true),
    balanced: make(['w6a8', 'w4a8', 'int8', 'fp8']),
    quality: make(['fp8', 'int8', 'w6a8', 'w4a8'])
  };
}

function selectFile(info, type, key, state, accept, label) {
  const available = choices(definitions(info, type)[key]) || [];
  const selected = Object.hasOwn(state || {}, key) ? state[key] : available.find(accept);
  if (!accept(selected) || !available.includes(selected)) {
    throw Error('Choose an installed ' + label + '. Check the file and click Recheck.');
  }
  return selected;
}

function checkValue(type, key, spec, value) {
  const [kind, opts = {}] = spec;
  const list = choices(spec);
  // Uploaded filenames can be in subfolders absent from LoadAudio's static list.
  if (list && !(type === 'LoadAudio' && key === 'audio') && !list.some(v => (v?.key ?? v) === value)) {
    throw Error(type + ' → ' + key + ': select an available option.');
  }
  if (kind === 'BOOLEAN' && typeof value !== 'boolean') throw Error(key + ' must be on or off.');
  if (kind === 'INT' || kind === 'FLOAT') {
    if (!Number.isFinite(value) || (kind === 'INT' && !Number.isSafeInteger(value))) {
      throw Error(key + ' must be a valid ' + kind.toLowerCase() + '.');
    }
    if (value < opts.min || value > opts.max) throw Error(key + ' is outside the installed node’s allowed range.');
  }
}

function node(info, type, overrides) {
  if (!info[type]) throw Error('Missing node: ' + type + '. Check the installed ComfyUI nodes and restart.');
  const defs = definitions(info, type), inputs = {};
  const voiceSlots = Object.keys(overrides).filter(key => /^voices\.voice[01]$/.test(key));
  for (const [key, spec] of Object.entries(defs)) {
    if (key === 'voices' && voiceSlots.length) continue;
    if (['PROMPT', 'EXTRA_PNGINFO', 'UNIQUE_ID'].includes(spec[0])) continue;
    let value = Object.hasOwn(overrides, key) ? overrides[key] : BASE[type]?.[key];
    if (value === undefined) value = defaultValue(spec);
    if (value === undefined) {
      if (Object.hasOwn(info[type].input?.required || {}, key)) {
        throw Error(type + ' needs an unsupported required input: ' + key + '. Check the installed node version.');
      }
      continue;
    }
    checkValue(type, key, spec, value);
    inputs[key] = value;
  }
  // Autogrow sockets are flattened in ComfyUI API prompts.
  for (const key of voiceSlots) inputs[key] = overrides[key];
  return {class_type: type, inputs};
}

function advancedOption(info, format) {
  const options = choices(definitions(info, 'SaveAudioAdvanced').format) || [];
  return options.find(opt => (opt?.key ?? opt) === format);
}
function formats(info) {
  return Object.keys(SAVE).filter(fmt => advancedOption(info, fmt) || info?.[SAVE[fmt]]);
}
function audioOutput(state, info) {
  const format = state.audioFormat ?? 'flac';
  if (!formats(info).includes(format)) throw Error('Choose an available audio format. Check the ComfyUI audio save nodes.');
  const inputs = {audio: ['31', 0], filename_prefix: state.prefix || BASE.SaveAudio.filename_prefix};
  const option = advancedOption(info, format);
  if (!option) return node(info, SAVE[format], inputs);
  const output = node(info, 'SaveAudioAdvanced', {...inputs, format});
  // A COMFY_DYNAMICCOMBO_V3 prompt uses "format" and "format.quality" keys.
  // ComfyUI nests the data for execute() only after it validates the prompt.
  for (const [key, spec] of Object.entries(option.inputs?.required || {})) {
    const value = defaultValue(spec);
    if (value === undefined) throw Error('Unsupported audio setting: ' + key);
    checkValue('SaveAudioAdvanced', key, spec, value);
    output.inputs['format.' + key] = value;
  }
  return output;
}

function asrLoader(asr, info) {
  const defs = definitions(info, 'Qwen3ASRLoader');
  const values = {...asr};
  if (defs.model_name) {
    values.model_name = selectFile(info, 'Qwen3ASRLoader', 'model_name', values, isASR,
      'Qwen3-ASR transcription model (not ForcedAligner), or type the transcript');
  } else if (defs.repo_id && /aligner/i.test(values.repo_id || '')) {
    throw Error('Select Qwen3-ASR for transcription. ForcedAligner requires existing text.');
  }
  return node(info, 'Qwen3ASRLoader', values);
}
function transcription(voice, info, load) {
  return node(info, 'Qwen3ASRTranscribe', {model: ['4', 0], audio: [load, 0], language: voice.language || 'auto'});
}
function compilePreview(voice, asr, info) {
  if (!voice?.file || voice.source === 'saved') throw Error('Upload a reference clip to preview its transcript.');
  if (!info.PreviewAny) throw Error('PreviewAny is missing. Use automatic transcription during generation or enter the transcript yourself.');
  return {
    '4': asrLoader(asr, info),
    '10': node(info, 'LoadAudio', {audio: voice.file}),
    '11': transcription(voice, info, '10'),
    '14': node(info, 'PreviewAny', {source: ['11', 0]})
  };
}

function compile(state, info) {
  if (!state.text?.trim()) throw Error('Write a script first.');
  if (![1, 2].includes(state.count)) throw Error('Choose one or two voices.');
  const tags = [...state.text.matchAll(/<\|speaker:(\d+)\|>/g)].map(m => Number(m[1]));
  if (tags.some(n => n >= state.count)) throw Error('The script uses a speaker that is not enabled.');
  if (state.count === 2 && state.text.split('\n').some(s => s.trim() && !/^<\|speaker:[01]\|>\s*\S/.test(s.trim()))) {
    throw Error('Start each nonempty dialogue line with speaker 0 or speaker 1. Use the speaker buttons.');
  }

  const model_name = selectFile(info, 'Drama3Loader', 'model_name', state.model, isModel, 'Drama 3 model');
  const codec_name = selectFile(info, 'Drama3CodecLoader', 'codec_name', state.codec, isCodec, 'Drama 3 codec');
  const graph = {
    '2': node(info, 'Drama3Loader', {...state.model, model_name}),
    '3': node(info, 'Drama3CodecLoader', {...state.codec, codec_name})
  };
  const generate = {...state.generation, text: state.text, seed: state.seed, model: ['2', 0]};
  const model = graph['2'].inputs;
  // An older installation may open a project whose hidden, newer controls
  // still have values. Emit only supported inputs and validate visible ones.
  if (definitions(info, 'Drama3Generate').voice_guidance && generate.voice_guidance > 0) {
    if (state.count !== 2 || !GUIDED.includes(generate.speakers)) {
      throw Error('Voice guidance requires dialogue in Together or Hearing the line before mode.');
    }
    if (model.pin_experts === false || (model.second_gpu && model.second_gpu !== 'none')) {
      throw Error('Use pinned experts and one GPU for voice guidance, or turn guidance off.');
    }
  }

  for (let i = 0; i < state.count; i++) {
    const voice = state.voices[i], label = i ? 'B' : 'A';
    const load = String(10 + i * 10), trans = String(11 + i * 10);
    const encode = String(12 + i * 10), save = String(13 + i * 10);
    if (voice.source === 'saved') {
      const names = choices(definitions(info, 'Drama3LoadVoice').voice);
      if (!voice.saved || !names?.includes(voice.saved)) throw Error('Choose a saved voice for Voice ' + label + '.');
      graph[encode] = node(info, 'Drama3LoadVoice', {voice: voice.saved});
    } else {
      if (!voice.file) throw Error('Upload a reference clip for Voice ' + label + '.');
      graph[load] = node(info, 'LoadAudio', {audio: voice.file});
      let transcript = voice.transcript?.trim();
      if (voice.transcriptMode === 'manual') {
        if (!transcript) throw Error('Type the exact reference transcript for Voice ' + label + '.');
        const prefix = transcript.match(/^<\|speaker:(\d+)\|>/);
        if (prefix && Number(prefix[1]) !== i) throw Error('Reference transcript speaker tag does not match Voice ' + label + '.');
      } else {
        graph['4'] ??= asrLoader(state.asr, info);
        graph[trans] = transcription(voice, info, load);
        transcript = [trans, 0];
      }
      graph[encode] = node(info, 'Drama3EncodeVoice', {codec: ['3', 0], audio: [load, 0], transcript});
      const usedInTake = !state.line || state.count === 1 || tags.includes(i);
      if (voice.save && usedInTake) {
        graph[save] = node(info, 'Drama3SaveVoice', {voice: [encode, 0], name: 'drama3/voice_' + label.toLowerCase()});
      }
    }
    generate['voices.voice' + i] = [encode, 0];
  }
  graph['30'] = node(info, 'Drama3Generate', generate);
  graph['31'] = node(info, 'Drama3Decode', {codec: ['3', 0], codes: ['30', 0], shorten_long_pauses: state.shorten});
  graph['33'] = audioOutput(state, info);
  return graph;
}

root.DramaGraph = {
  BASE, definitions, defaultValue, formats, isASR, isModel, isCodec, autoFrames, presets, compilePreview, compile
};
if (typeof module !== 'undefined') module.exports = root.DramaGraph;
})(globalThis);
