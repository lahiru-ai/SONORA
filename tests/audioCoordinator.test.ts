import { describe, it, expect, beforeEach } from 'vitest';
import { AudioCoordinator, AudioCommand, AudioCoordinatorState } from '../electron/media/audioCoordinator';

describe('AudioCoordinator — Exclusive Audio Playback', () => {
  let coordinator: AudioCoordinator;
  let commands: AudioCommand[];
  let states: AudioCoordinatorState[];
  let webPausedCalls: number;
  let mockWebAudible: boolean;

  beforeEach(() => {
    coordinator = new AudioCoordinator();
    commands = [];
    states = [];
    webPausedCalls = 0;
    mockWebAudible = false;

    coordinator.configure({
      sendCommand: (cmd) => commands.push(cmd),
      sendState: (st) => states.push(st),
      isWebAudible: () => mockWebAudible,
      pauseWebMedia: async () => {
        webPausedCalls += 1;
        mockWebAudible = false;
        return { pausedCount: 1, stillAudible: false };
      },
    });
  });

  it('Scenario 1: Music -> Web audio pauses local music and does not auto-resume when web stops', async () => {
    const focus = await coordinator.requestFocus('music');
    expect(focus.granted).toBe(true);
    expect(coordinator.getState().activeSource).toBe('music');

    // Web audio starts
    mockWebAudible = true;
    const webState = coordinator.onWebAudioStateChanged(true);
    expect(webState.activeSource).toBe('web');
    expect(webState.musicPlaying).toBe(false);
    expect(commands).toEqual([
      {
        target: 'music',
        action: 'pause',
        reason: 'Music paused because Web Player started playing.',
      },
    ]);

    // Web audio ends or is manually paused -> local music must NOT auto-resume
    commands = [];
    mockWebAudible = false;
    const afterEnd = coordinator.onWebAudioStateChanged(false);
    expect(afterEnd.activeSource).toBe('none');
    expect(afterEnd.musicPlaying).toBe(false);
    expect(commands).toEqual([]);
  });

  it('Scenario 2: Web audio -> Music pauses web media and grants focus to music', async () => {
    mockWebAudible = true;
    coordinator.onWebAudioStateChanged(true);
    expect(coordinator.getState().activeSource).toBe('web');

    const focus = await coordinator.requestFocus('music');
    expect(focus.granted).toBe(true);
    expect(focus.pausedSources).toContain('web');
    expect(webPausedCalls).toBe(1);
    expect(mockWebAudible).toBe(false);
    expect(coordinator.getState().activeSource).toBe('music');
    expect(coordinator.getState().webAudible).toBe(false);
  });

  it('Scenario 3: Music -> Local Video and Local Video -> Music', async () => {
    await coordinator.requestFocus('music');
    expect(coordinator.getState().activeSource).toBe('music');

    const vFocus = await coordinator.requestFocus('video');
    expect(vFocus.granted).toBe(true);
    expect(vFocus.pausedSources).toEqual(['music']);
    expect(coordinator.getState().activeSource).toBe('video');
    expect(coordinator.getState().musicPlaying).toBe(false);
    expect(commands[commands.length - 1]).toEqual({
      target: 'music',
      action: 'pause',
      reason: 'Music paused because Video Player started playing.',
    });

    // Now Music starts while Video is playing
    const mFocus = await coordinator.requestFocus('music');
    expect(mFocus.granted).toBe(true);
    expect(mFocus.pausedSources).toEqual(['video']);
    expect(coordinator.getState().activeSource).toBe('music');
    expect(coordinator.getState().videoPlaying).toBe(false);
    expect(commands[commands.length - 1]).toEqual({
      target: 'video',
      action: 'pause',
      reason: 'Video paused because Music Player started playing.',
    });
  });

  it('Scenario 4: Video -> Web audio pauses local video', async () => {
    await coordinator.requestFocus('video');
    expect(coordinator.getState().activeSource).toBe('video');

    mockWebAudible = true;
    const s = coordinator.onWebAudioStateChanged(true);
    expect(s.activeSource).toBe('web');
    expect(s.videoPlaying).toBe(false);
    expect(commands[commands.length - 1]).toEqual({
      target: 'video',
      action: 'pause',
      reason: 'Video paused because Web Player started playing.',
    });
  });

  it('Scenario 5: Manual pause and resume never auto-starts another source', async () => {
    await coordinator.requestFocus('music');
    const paused = coordinator.reportSourceState('music', false);
    expect(paused.activeSource).toBe('none');
    expect(paused.musicPlaying).toBe(false);
    expect(commands).toEqual([]);

    const resumed = await coordinator.requestFocus('music');
    expect(resumed.granted).toBe(true);
    expect(coordinator.getState().activeSource).toBe('music');
  });

  it('Scenario 6: Rapid switching & stale web audible suppression avoids event loops', async () => {
    mockWebAudible = true;
    coordinator.onWebAudioStateChanged(true);

    // Music requests focus -> pauses web
    const focus = await coordinator.requestFocus('music');
    expect(focus.granted).toBe(true);
    expect(coordinator.getState().activeSource).toBe('music');

    // Immediate stale audible=true bounce within suppression window is ignored
    const bounced = coordinator.onWebAudioStateChanged(true);
    expect(bounced.activeSource).toBe('music');
    expect(bounced.musicPlaying).toBe(true);
    expect(commands).toEqual([]);
  });

  it('Scenario 7: Browser view destruction clears web audible state cleanly', () => {
    mockWebAudible = true;
    coordinator.onWebAudioStateChanged(true);
    expect(coordinator.getState().activeSource).toBe('web');

    const afterDestroy = coordinator.onWebViewDestroyed();
    expect(afterDestroy.webAudible).toBe(false);
    expect(afterDestroy.activeSource).toBe('none');
  });

  it('Scenario 8: Reports limitation when web audio cannot be paused via HTML5 controls', async () => {
    coordinator.configure({
      pauseWebMedia: async () => ({
        pausedCount: 0,
        stillAudible: true,
        limitation: 'Website audio could not be paused via standard HTML5 media controls.',
      }),
      isWebAudible: () => true,
    });
    mockWebAudible = true;
    coordinator.onWebAudioStateChanged(true);

    const focus = await coordinator.requestFocus('music');
    expect(focus.granted).toBe(true);
    expect(focus.webPauseResult?.stillAudible).toBe(true);
    expect(focus.webPauseResult?.limitation).toContain('could not be paused');
  });
});
