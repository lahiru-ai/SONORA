import { EqualizerPreset } from '@/types/sonora';

export const EQ_FREQUENCIES = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
export const EQ_LABELS = ['32', '64', '125', '250', '500', '1K', '2K', '4K', '8K', '16K'];

export const BUILTIN_EQ_PRESETS: EqualizerPreset[] = [
  { id: 'normal', name: 'Normal', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], bass: 0, treble: 0, preamp: 0 },
  { id: 'pop', name: 'Pop', gains: [-1, 2, 4, 4, 2, 0, -1, -1, 1, 2], bass: 1, treble: 1, preamp: 0 },
  { id: 'rock', name: 'Rock', gains: [4, 3, 2, 0, -1, -1, 1, 3, 4, 4], bass: 2, treble: 2, preamp: 0 },
  { id: 'jazz', name: 'Jazz', gains: [3, 2, 1, 2, -1, -1, 0, 1, 2, 3], bass: 1, treble: 1, preamp: 0 },
  { id: 'classical', name: 'Classical', gains: [4, 3, 2, 1, 0, 0, 0, 2, 3, 4], bass: 1, treble: 2, preamp: 0 },
  { id: 'electronic', name: 'Electronic', gains: [5, 4, 2, 0, -2, 1, 2, 4, 5, 5], bass: 3, treble: 2, preamp: 0 },
];

export interface AudioEngineCallbacks {
  onTimeUpdate: (currentTime: number, duration: number) => void;
  onEnded: () => void;
  onError: (message: string) => void;
  onPlayStateChange: (isPlaying: boolean) => void;
  onLoadedMetadata: (duration: number) => void;
}

class SonoraAudioEngine {
  private audio: HTMLAudioElement;
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private preampNode: GainNode | null = null;
  private bassNode: BiquadFilterNode | null = null;
  private trebleNode: BiquadFilterNode | null = null;
  private eqNodes: BiquadFilterNode[] = [];
  private eqEnabled = false;
  private eqGains: number[] = new Array(10).fill(0);
  private bassGain = 0;
  private trebleGain = 0;
  private preampDb = 0;
  private callbacks: AudioEngineCallbacks | null = null;

  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'metadata';
    this.audio.crossOrigin = 'anonymous';

    this.audio.addEventListener('timeupdate', () => {
      this.callbacks?.onTimeUpdate(this.audio.currentTime || 0, this.audio.duration || 0);
    });

    this.audio.addEventListener('loadedmetadata', () => {
      const dur = isFinite(this.audio.duration) ? this.audio.duration : 0;
      this.callbacks?.onLoadedMetadata(dur);
    });

    this.audio.addEventListener('ended', () => {
      this.callbacks?.onEnded();
    });

    this.audio.addEventListener('play', () => {
      this.callbacks?.onPlayStateChange(true);
    });

    this.audio.addEventListener('pause', () => {
      this.callbacks?.onPlayStateChange(false);
    });

    this.audio.addEventListener('error', () => {
      const err = this.audio.error;
      let msg = 'Failed to load or play this audio file.';
      if (err) {
        if (err.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED) {
          msg = 'Audio format is not supported or file is missing.';
        } else if (err.code === MediaError.MEDIA_ERR_DECODE) {
          msg = 'Audio file could not be decoded.';
        } else if (err.code === MediaError.MEDIA_ERR_NETWORK) {
          msg = 'Network/stream error while loading audio.';
        }
      }
      this.callbacks?.onError(msg);
    });
  }

  public setCallbacks(cb: AudioEngineCallbacks): void {
    this.callbacks = cb;
  }

  private ensureWebAudioGraph(): void {
    if (this.audioCtx) return;

    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;

    this.audioCtx = new AudioCtx();
    this.sourceNode = this.audioCtx.createMediaElementSource(this.audio);

    this.preampNode = this.audioCtx.createGain();
    this.bassNode = this.audioCtx.createBiquadFilter();
    this.bassNode.type = 'lowshelf';
    this.bassNode.frequency.value = 100;

    this.trebleNode = this.audioCtx.createBiquadFilter();
    this.trebleNode.type = 'highshelf';
    this.trebleNode.frequency.value = 8000;

    this.eqNodes = EQ_FREQUENCIES.map((freq, idx) => {
      const filter = this.audioCtx!.createBiquadFilter();
      filter.type = idx === 0 ? 'lowshelf' : idx === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
      filter.frequency.value = freq;
      filter.Q.value = 1.4;
      filter.gain.value = 0;
      return filter;
    });

    // Connect chain: source -> preamp -> bass -> eq[0..9] -> treble -> destination
    let prev: AudioNode = this.sourceNode;
    prev.connect(this.preampNode);
    prev = this.preampNode;

    prev.connect(this.bassNode);
    prev = this.bassNode;

    for (const node of this.eqNodes) {
      prev.connect(node);
      prev = node;
    }

    prev.connect(this.trebleNode);
    this.trebleNode.connect(this.audioCtx.destination);

    this.applyEqualizerValues();
  }

  public async loadAndPlay(srcUrl: string, startPosition = 0, autoPlay = true): Promise<void> {
    this.ensureWebAudioGraph();
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume().catch(() => {});
    }

    if (this.audio.src !== srcUrl) {
      this.audio.src = srcUrl;
      this.audio.load();
    }

    if (startPosition > 0) {
      const onMeta = () => {
        if (isFinite(this.audio.duration) && startPosition < this.audio.duration) {
          this.audio.currentTime = startPosition;
        }
        this.audio.removeEventListener('loadedmetadata', onMeta);
      };
      this.audio.addEventListener('loadedmetadata', onMeta);
    }

    if (autoPlay) {
      await this.audio.play();
    }
  }

  public async play(): Promise<void> {
    this.ensureWebAudioGraph();
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume().catch(() => {});
    }
    if (this.audio.src) {
      await this.audio.play();
    }
  }

  public pause(): void {
    this.audio.pause();
  }

  public stop(): void {
    this.audio.pause();
    this.audio.currentTime = 0;
  }

  public seek(timeSeconds: number): void {
    if (!this.audio.src || !isFinite(this.audio.duration)) return;
    const clamped = Math.max(0, Math.min(timeSeconds, this.audio.duration));
    this.audio.currentTime = clamped;
  }

  public setVolume(volume: number, muted = false): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this.audio.volume = clamped;
    this.audio.muted = muted;
  }

  public updateEqualizer(config: {
    enabled: boolean;
    gains: number[];
    bass: number;
    treble: number;
    preamp: number;
  }): void {
    this.eqEnabled = config.enabled;
    this.eqGains = [...config.gains];
    this.bassGain = config.bass;
    this.trebleGain = config.treble;
    this.preampDb = config.preamp;
    this.applyEqualizerValues();
  }

  private applyEqualizerValues(): void {
    if (!this.audioCtx || !this.preampNode || !this.bassNode || !this.trebleNode) return;

    if (!this.eqEnabled) {
      this.preampNode.gain.value = 1;
      this.bassNode.gain.value = 0;
      this.trebleNode.gain.value = 0;
      this.eqNodes.forEach((n) => {
        n.gain.value = 0;
      });
      return;
    }

    this.preampNode.gain.value = Math.pow(10, this.preampDb / 20);
    this.bassNode.gain.value = this.bassGain;
    this.trebleNode.gain.value = this.trebleGain;
    this.eqNodes.forEach((node, idx) => {
      node.gain.value = this.eqGains[idx] ?? 0;
    });
  }
}

export const audioEngine = new SonoraAudioEngine();
