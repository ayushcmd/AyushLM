export interface AudioEngineCallbacks {
  onAudioChunk: (base64Pcm16k: string) => void;
  onInputLevel?: (level: number) => void;
  onOutputStateChange?: (playing: boolean) => void;
}

const TARGET_INPUT_SAMPLE_RATE = 16000;
const OUTPUT_SAMPLE_RATE = 24000;
const CHUNK_SAMPLE_COUNT = 1600; // 100ms at 16kHz

const WORKLET_PROCESSOR_CODE = `
class AyushPcmCaptureProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (input && input[0] && input[0].length > 0) {
      this.port.postMessage(new Float32Array(input[0]));
    }
    return true;
  }
}
registerProcessor('ayush-pcm-capture', AyushPcmCaptureProcessor);
`;

export function resampleFloat32(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate || input.length === 0) return input;
  const ratio = fromRate / toRate;
  const outLength = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const srcIdx = i * ratio;
    const idx0 = Math.floor(srcIdx);
    const idx1 = Math.min(input.length - 1, idx0 + 1);
    const frac = srcIdx - idx0;
    out[i] = input[idx0] * (1 - frac) + input[idx1] * frac;
  }
  return out;
}

export function float32ToPcm16Bytes(samples: Float32Array): Uint8Array {
  const buf = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buf);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    const int16 = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    view.setInt16(i * 2, Math.round(int16), true);
  }
  return new Uint8Array(buf);
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

export function base64ToPcm16Float32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const sampleCount = Math.floor(len / 2);
  const out = new Float32Array(sampleCount);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < sampleCount; i++) {
    out[i] = view.getInt16(i * 2, true) / 32768;
  }
  return out;
}

export function isVoiceAudioSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const hasMic = Boolean(navigator?.mediaDevices?.getUserMedia);
  const hasAudioCtx = Boolean(window.AudioContext || (window as any).webkitAudioContext);
  return hasMic && hasAudioCtx;
}

export class LiveVoiceAudioEngine {
  private callbacks: AudioEngineCallbacks;
  private stream: MediaStream | null = null;
  private captureCtx: AudioContext | null = null;
  private playbackCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserData: Uint8Array<ArrayBuffer> | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private scriptNode: ScriptProcessorNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private workletBlobUrl: string | null = null;

  private activePlaybackNodes = new Set<AudioBufferSourceNode>();
  private nextPlayTime = 0;
  private pendingSamples: number[] = [];
  private muted = false;
  private disposed = false;

  constructor(callbacks: AudioEngineCallbacks) {
    this.callbacks = callbacks;
  }

  async startCapture(): Promise<void> {
    if (this.disposed) {
      return;
    }
    if (!isVoiceAudioSupported()) {
      throw new Error('UNSUPPORTED_BROWSER');
    }

    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        sampleRate: TARGET_INPUT_SAMPLE_RATE,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });

    if (this.disposed) {
      this.stopTracks();
      return;
    }

    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    this.captureCtx = new AudioCtx({ sampleRate: TARGET_INPUT_SAMPLE_RATE });
    if (this.captureCtx.state === 'suspended') {
      await this.captureCtx.resume();
    }

    if (this.disposed) {
      this.dispose();
      return;
    }

    this.sourceNode = this.captureCtx.createMediaStreamSource(this.stream);
    const inputRate = this.captureCtx.sampleRate;

    const handleFrame = (frame: Float32Array) => {
      if (this.disposed || this.muted) {
        this.callbacks.onInputLevel?.(0);
        return;
      }

      let sumSq = 0;
      for (let i = 0; i < frame.length; i++) {
        sumSq += frame[i] * frame[i];
      }
      const rms = Math.sqrt(sumSq / Math.max(1, frame.length));
      this.callbacks.onInputLevel?.(Math.min(1, rms * 4));

      const resampled = resampleFloat32(frame, inputRate, TARGET_INPUT_SAMPLE_RATE);
      for (let i = 0; i < resampled.length; i++) {
        this.pendingSamples.push(resampled[i]);
      }

      while (this.pendingSamples.length >= CHUNK_SAMPLE_COUNT) {
        const chunk = new Float32Array(this.pendingSamples.splice(0, CHUNK_SAMPLE_COUNT));
        const pcmBytes = float32ToPcm16Bytes(chunk);
        this.callbacks.onAudioChunk(bytesToBase64(pcmBytes));
      }
    };

    if (this.captureCtx.audioWorklet && typeof Blob !== 'undefined' && typeof URL?.createObjectURL === 'function') {
      try {
        const blob = new Blob([WORKLET_PROCESSOR_CODE], { type: 'application/javascript' });
        this.workletBlobUrl = URL.createObjectURL(blob);
        await this.captureCtx.audioWorklet.addModule(this.workletBlobUrl);
        if (this.disposed) {
          this.dispose();
          return;
        }
        this.workletNode = new AudioWorkletNode(this.captureCtx, 'ayush-pcm-capture');
        this.workletNode.port.onmessage = (e) => {
          if (e.data instanceof Float32Array) {
            handleFrame(e.data);
          }
        };
        this.sourceNode.connect(this.workletNode);
        this.workletNode.connect(this.captureCtx.destination);
        return;
      } catch {
        // Fall back to ScriptProcessorNode if AudioWorklet registration fails
      }
    }

    this.scriptNode = this.captureCtx.createScriptProcessor(2048, 1, 1);
    this.scriptNode.onaudioprocess = (e) => {
      handleFrame(e.inputBuffer.getChannelData(0));
    };
    this.sourceNode.connect(this.scriptNode);
    this.scriptNode.connect(this.captureCtx.destination);
  }

  private ensurePlaybackContext(): AudioContext {
    if (!this.playbackCtx) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx({ sampleRate: OUTPUT_SAMPLE_RATE });
      if (!ctx || typeof ctx.createAnalyser !== 'function') {
        throw new Error('AUDIO_CONTEXT_UNAVAILABLE');
      }
      this.playbackCtx = ctx;
      this.analyser = this.playbackCtx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyserData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      this.analyser.connect(this.playbackCtx.destination);
    }
    if (this.playbackCtx.state === 'suspended') {
      void this.playbackCtx.resume();
    }
    return this.playbackCtx;
  }

  preparePlayback(): void {
    if (this.disposed || typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ensurePlaybackContext();
    } catch {
      // Ignore in test mocks or restricted environments until playback is required
    }
  }

  enqueueOutputAudio(base64Pcm24k: string): boolean {
    if (this.disposed) return false;
    const samples = base64ToPcm16Float32(base64Pcm24k);
    if (samples.length === 0) return false;

    const ctx = this.ensurePlaybackContext();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const buffer = ctx.createBuffer(1, samples.length, OUTPUT_SAMPLE_RATE);
    buffer.getChannelData(0).set(samples);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.analyser || ctx.destination);

    const startAt = Math.max(ctx.currentTime + 0.01, this.nextPlayTime);
    this.nextPlayTime = startAt + buffer.duration;

    this.activePlaybackNodes.add(source);
    if (this.activePlaybackNodes.size === 1) {
      this.callbacks.onOutputStateChange?.(true);
    }

    source.onended = () => {
      this.activePlaybackNodes.delete(source);
      if (this.activePlaybackNodes.size === 0) {
        this.callbacks.onOutputStateChange?.(false);
      }
    };

    source.start(startAt);
    return true;
  }

  clearPlaybackQueue(): void {
    for (const node of this.activePlaybackNodes) {
      try {
        node.onended = null;
        node.stop();
        node.disconnect();
      } catch {
        // Ignore already stopped nodes
      }
    }
    this.activePlaybackNodes.clear();
    if (this.playbackCtx) {
      this.nextPlayTime = this.playbackCtx.currentTime;
    } else {
      this.nextPlayTime = 0;
    }
    this.callbacks.onOutputStateChange?.(false);
  }

  getOutputLevel(): number {
    if (
      !this.analyser ||
      typeof this.analyser.getByteTimeDomainData !== 'function' ||
      !this.analyserData ||
      this.activePlaybackNodes.size === 0
    ) {
      return 0;
    }
    this.analyser.getByteTimeDomainData(this.analyserData);
    let sumSq = 0;
    for (let i = 0; i < this.analyserData.length; i++) {
      const normalized = (this.analyserData[i] - 128) / 128;
      sumSq += normalized * normalized;
    }
    return Math.min(1, Math.sqrt(sumSq / this.analyserData.length) * 3.5);
  }

  setMuted(nextMuted: boolean): void {
    this.muted = nextMuted;
    this.pendingSamples = [];
    if (this.stream) {
      for (const track of this.stream.getAudioTracks()) {
        track.enabled = !nextMuted;
      }
    }
    if (nextMuted) {
      this.callbacks.onInputLevel?.(0);
    }
  }

  isPlaying(): boolean {
    return this.activePlaybackNodes.size > 0;
  }

  private stopTracks(): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      }
      this.stream = null;
    }
  }

  dispose(): void {
    this.disposed = true;
    this.pendingSamples = [];
    this.clearPlaybackQueue();
    this.stopTracks();

    try {
      this.workletNode?.disconnect();
      this.scriptNode?.disconnect();
      this.sourceNode?.disconnect();
      this.analyser?.disconnect();
    } catch {
      // Ignore disconnect errors
    }

    if (this.workletBlobUrl) {
      URL.revokeObjectURL(this.workletBlobUrl);
      this.workletBlobUrl = null;
    }

    void this.captureCtx?.close().catch(() => {});
    void this.playbackCtx?.close().catch(() => {});
    this.captureCtx = null;
    this.playbackCtx = null;
  }
}
