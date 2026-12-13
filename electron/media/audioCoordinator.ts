export type AudioSource = 'none' | 'music' | 'video' | 'web';

export interface AudioCoordinatorState {
  activeSource: AudioSource;
  musicPlaying: boolean;
  videoPlaying: boolean;
  webAudible: boolean;
  lastReason: string | null;
}

export interface AudioCommand {
  target: 'music' | 'video';
  action: 'pause';
  reason?: string;
}

export interface WebMediaPauseResult {
  pausedCount: number;
  stillAudible: boolean;
  limitation?: string;
}

export interface FocusRequestResult {
  granted: boolean;
  activeSource: AudioSource;
  pausedSources: Array<'music' | 'video' | 'web'>;
  webPauseResult?: WebMediaPauseResult;
}

export interface AudioCoordinatorHooks {
  pauseWebMedia?: () => Promise<WebMediaPauseResult>;
  isWebAudible?: () => boolean;
  sendCommand?: (cmd: AudioCommand) => void;
  sendState?: (state: AudioCoordinatorState) => void;
}

const SUPPRESS_WEB_FOCUS_MS = 350;

export class AudioCoordinator {
  private activeSource: AudioSource = 'none';
  private musicPlaying = false;
  private videoPlaying = false;
  private webAudible = false;
  private lastReason: string | null = null;
  private hooks: AudioCoordinatorHooks = {};
  private suppressWebFocusUntil = 0;
  private transitionSeq = 0;

  public configure(hooks: AudioCoordinatorHooks): void {
    this.hooks = { ...this.hooks, ...hooks };
  }

  public reset(): void {
    this.activeSource = 'none';
    this.musicPlaying = false;
    this.videoPlaying = false;
    this.webAudible = false;
    this.lastReason = null;
    this.suppressWebFocusUntil = 0;
    this.transitionSeq = 0;
  }

  public getState(): AudioCoordinatorState {
    return {
      activeSource: this.activeSource,
      musicPlaying: this.musicPlaying,
      videoPlaying: this.videoPlaying,
      webAudible: this.webAudible,
      lastReason: this.lastReason,
    };
  }

  private emitState(): void {
    this.hooks.sendState?.(this.getState());
  }

  private recomputeActiveSourceIfIdle(): void {
    if (this.musicPlaying) {
      this.activeSource = 'music';
    } else if (this.videoPlaying) {
      this.activeSource = 'video';
    } else if (this.webAudible) {
      this.activeSource = 'web';
    } else {
      this.activeSource = 'none';
    }
  }

  /**
   * Called when Music Player or Video Player is about to start playing.
   * Pauses any other active audio source (including Web Player HTML5 media)
   * before granting focus to the requested source.
   */
  public async requestFocus(source: 'music' | 'video'): Promise<FocusRequestResult> {
    const seq = ++this.transitionSeq;
    const pausedSources: Array<'music' | 'video' | 'web'> = [];
    let webPauseResult: WebMediaPauseResult | undefined;

    const otherLocal: 'music' | 'video' = source === 'music' ? 'video' : 'music';
    const otherLocalPlaying = otherLocal === 'music' ? this.musicPlaying : this.videoPlaying;

    if (otherLocalPlaying || this.activeSource === otherLocal) {
      const reason =
        source === 'music'
          ? 'Video paused because Music Player started playing.'
          : 'Music paused because Video Player started playing.';
      if (otherLocal === 'music') this.musicPlaying = false;
      else this.videoPlaying = false;
      this.lastReason = reason;
      pausedSources.push(otherLocal);
      this.hooks.sendCommand?.({ target: otherLocal, action: 'pause', reason });
    }

    const webCurrentlyAudible = this.webAudible || Boolean(this.hooks.isWebAudible?.());
    if (webCurrentlyAudible || this.activeSource === 'web') {
      this.suppressWebFocusUntil = Date.now() + SUPPRESS_WEB_FOCUS_MS;
      if (this.hooks.pauseWebMedia) {
        webPauseResult = await this.hooks.pauseWebMedia();
      }
      // If a newer transition superseded this async pause, abort cleanly.
      if (seq !== this.transitionSeq) {
        return {
          granted: false,
          activeSource: this.activeSource,
          pausedSources,
          webPauseResult,
        };
      }
      this.webAudible = Boolean(webPauseResult?.stillAudible);
      this.lastReason =
        source === 'music'
          ? 'Web Player paused because Music Player started playing.'
          : 'Web Player paused because Video Player started playing.';
      pausedSources.push('web');
    }

    if (source === 'music') {
      this.musicPlaying = true;
      this.videoPlaying = false;
    } else {
      this.videoPlaying = true;
      this.musicPlaying = false;
    }
    this.activeSource = source;
    this.emitState();

    return {
      granted: true,
      activeSource: this.activeSource,
      pausedSources,
      webPauseResult,
    };
  }

  /**
   * Synchronizes play/pause state reported by the renderer for local Music or Video.
   * Never auto-resumes another source when a source is paused.
   */
  public reportSourceState(source: 'music' | 'video', playing: boolean): AudioCoordinatorState {
    if (source === 'music') {
      this.musicPlaying = playing;
      if (playing) {
        if (this.videoPlaying) {
          this.videoPlaying = false;
          this.hooks.sendCommand?.({
            target: 'video',
            action: 'pause',
            reason: 'Video paused because Music Player started playing.',
          });
        }
        if (this.webAudible || this.hooks.isWebAudible?.()) {
          this.suppressWebFocusUntil = Date.now() + SUPPRESS_WEB_FOCUS_MS;
          void this.hooks.pauseWebMedia?.().then((res) => {
            this.webAudible = Boolean(res?.stillAudible);
            this.emitState();
          });
        }
        this.activeSource = 'music';
      } else if (this.activeSource === 'music') {
        this.recomputeActiveSourceIfIdle();
      }
    } else {
      this.videoPlaying = playing;
      if (playing) {
        if (this.musicPlaying) {
          this.musicPlaying = false;
          this.hooks.sendCommand?.({
            target: 'music',
            action: 'pause',
            reason: 'Music paused because Video Player started playing.',
          });
        }
        if (this.webAudible || this.hooks.isWebAudible?.()) {
          this.suppressWebFocusUntil = Date.now() + SUPPRESS_WEB_FOCUS_MS;
          void this.hooks.pauseWebMedia?.().then((res) => {
            this.webAudible = Boolean(res?.stillAudible);
            this.emitState();
          });
        }
        this.activeSource = 'video';
      } else if (this.activeSource === 'video') {
        this.recomputeActiveSourceIfIdle();
      }
    }

    const state = this.getState();
    this.emitState();
    return state;
  }

  /**
   * Called from WebContentsView's `audio-state-changed` event.
   * When the embedded Web Player becomes audible, pauses any playing local
   * Music or Video without ever auto-resuming them later.
   */
  public onWebAudioStateChanged(audible: boolean): AudioCoordinatorState {
    if (audible) {
      // Ignore stale audible bounce right after we intentionally paused web media
      if (Date.now() < this.suppressWebFocusUntil && (this.activeSource === 'music' || this.activeSource === 'video')) {
        return this.getState();
      }

      this.webAudible = true;

      if (this.musicPlaying || this.activeSource === 'music') {
        const reason = 'Music paused because Web Player started playing.';
        this.musicPlaying = false;
        this.lastReason = reason;
        this.hooks.sendCommand?.({ target: 'music', action: 'pause', reason });
      }

      if (this.videoPlaying || this.activeSource === 'video') {
        const reason = 'Video paused because Web Player started playing.';
        this.videoPlaying = false;
        this.lastReason = reason;
        this.hooks.sendCommand?.({ target: 'video', action: 'pause', reason });
      }

      this.activeSource = 'web';
    } else {
      this.webAudible = false;
      if (this.activeSource === 'web') {
        this.recomputeActiveSourceIfIdle();
      }
    }

    const state = this.getState();
    this.emitState();
    return state;
  }

  public onWebViewDestroyed(): AudioCoordinatorState {
    this.webAudible = false;
    if (this.activeSource === 'web') {
      this.recomputeActiveSourceIfIdle();
    }
    const state = this.getState();
    this.emitState();
    return state;
  }
}

export const audioCoordinator = new AudioCoordinator();
