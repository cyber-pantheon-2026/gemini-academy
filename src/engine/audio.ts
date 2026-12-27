import { DEFAULT_BGM_TRACKS } from '../data/academyData';
import type { AudioSettings, BgmPlayMode, BgmTrackDef } from '../types';

class AcademyAudioEngine {
  private ctx: AudioContext | null = null;
  private bgmEl: HTMLAudioElement | null = null;
  private tracks: BgmTrackDef[] = [...DEFAULT_BGM_TRACKS];
  private settings: AudioSettings = {
    bgmVolume: 0.45,
    sfxVolume: 0.65,
    muted: false,
    playMode: 'order',
    currentTrackIndex: 0,
  };
  private isPlayingBgm = false;
  private trackListeners = new Set<() => void>();
  private manifestLoaded = false;

  public subscribe(listener: () => void): () => void {
    this.trackListeners.add(listener);
    return () => this.trackListeners.delete(listener);
  }

  private emit() {
    for (const l of this.trackListeners) l();
  }

  public getTracks(): BgmTrackDef[] {
    return this.tracks;
  }

  public getIsPlaying(): boolean {
    return this.isPlayingBgm;
  }

  public async loadTracksManifest(): Promise<BgmTrackDef[]> {
    if (this.manifestLoaded || typeof window === 'undefined') return this.tracks;
    this.manifestLoaded = true;
    try {
      const res = await fetch('./assets/audio/tracks.json', { cache: 'no-cache' });
      if (!res.ok) return this.tracks;
      const parsed = (await res.json()) as { tracks?: Array<BgmTrackDef & { url?: string; file?: string }> } | Array<BgmTrackDef & { url?: string; file?: string }>;
      const list = Array.isArray(parsed) ? parsed : parsed.tracks;
      if (Array.isArray(list) && list.length > 0) {
        this.tracks = list.map((tr) => ({
          id: tr.id,
          src: tr.src || tr.url || (tr.file ? `./assets/audio/${tr.file}` : ''),
          title: tr.title,
          mood: tr.mood,
        }));
        this.emit();
      }
    } catch {
      // Keep default 5 medieval track definitions
    }
    return this.tracks;
  }

  public applySettings(next: AudioSettings) {
    const prevIdx = this.settings.currentTrackIndex;
    this.settings = { ...next };
    if (this.bgmEl) {
      this.bgmEl.volume = next.muted ? 0 : Math.max(0, Math.min(1, next.bgmVolume));
      this.bgmEl.loop = next.playMode === 'loop';
      if (prevIdx !== next.currentTrackIndex && this.isPlayingBgm) {
        this.loadAndPlayTrack(next.currentTrackIndex);
      }
    }
    this.emit();
  }

  private ensureBgmElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.bgmEl) {
      const audio = new Audio();
      audio.preload = 'none';
      audio.addEventListener('ended', () => {
        this.handleTrackEnded();
      });
      audio.addEventListener('error', () => {
        // Gracefully pause if track file is not yet available
        this.isPlayingBgm = false;
        this.emit();
      });
      this.bgmEl = audio;
    }
    return this.bgmEl;
  }

  private handleTrackEnded() {
    if (this.settings.playMode === 'loop') {
      this.loadAndPlayTrack(this.settings.currentTrackIndex);
      return;
    }
    const total = this.tracks.length;
    if (total <= 0) return;
    let nextIdx = (this.settings.currentTrackIndex + 1) % total;
    if (this.settings.playMode === 'shuffle' && total > 1) {
      let pick = nextIdx;
      for (let i = 0; i < 6; i++) {
        const candidate = Math.floor(Math.random() * total);
        if (candidate !== this.settings.currentTrackIndex) {
          pick = candidate;
          break;
        }
      }
      nextIdx = pick;
    }
    this.settings.currentTrackIndex = nextIdx;
    this.loadAndPlayTrack(nextIdx);
  }

  public loadAndPlayTrack(index: number): number {
    const total = Math.max(1, this.tracks.length);
    const safeIdx = ((index % total) + total) % total;
    this.settings.currentTrackIndex = safeIdx;
    const el = this.ensureBgmElement();
    if (!el) return safeIdx;
    const track = this.tracks[safeIdx];
    el.src = track.src;
    el.loop = this.settings.playMode === 'loop';
    el.volume = this.settings.muted ? 0 : Math.max(0, Math.min(1, this.settings.bgmVolume));
    el.play()
      .then(() => {
        this.isPlayingBgm = true;
        this.emit();
      })
      .catch(() => {
        this.isPlayingBgm = false;
        this.emit();
      });
    return safeIdx;
  }

  public togglePlayBgm(): boolean {
    const el = this.ensureBgmElement();
    if (!el) return false;
    if (this.isPlayingBgm) {
      el.pause();
      this.isPlayingBgm = false;
      this.emit();
      return false;
    }
    this.loadAndPlayTrack(this.settings.currentTrackIndex);
    return true;
  }

  public stepTrack(delta: number): number {
    const total = Math.max(1, this.tracks.length);
    const nextIdx =
      this.settings.playMode === 'shuffle' && total > 1
        ? (this.settings.currentTrackIndex + 1 + Math.floor(Math.random() * (total - 1))) % total
        : (((this.settings.currentTrackIndex + delta) % total) + total) % total;
    this.loadAndPlayTrack(nextIdx);
    return nextIdx;
  }

  public setPlayMode(mode: BgmPlayMode) {
    this.settings.playMode = mode;
    if (this.bgmEl) this.bgmEl.loop = mode === 'loop';
    this.emit();
  }

  // ── Web Audio SFX Synth ──────────────────────────────────────────────

  private ensureContext(): AudioContext | null {
    if (this.settings.muted || this.settings.sfxVolume <= 0.001 || typeof window === 'undefined') {
      return null;
    }
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  public playTone(
    freq: number,
    duration = 0.12,
    type: OscillatorType = 'sine',
    volume = 0.08,
    delay = 0
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const scaledVol = Math.max(0.0001, volume * this.settings.sfxVolume);
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(scaledVol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playClick() {
    this.playTone(660, 0.06, 'triangle', 0.07);
  }

  public playCoin() {
    this.playTone(880, 0.08, 'sine', 0.07, 0);
    this.playTone(1318.5, 0.12, 'sine', 0.065, 0.055);
  }

  public playUpgrade() {
    this.playTone(523.25, 0.09, 'triangle', 0.08, 0);
    this.playTone(659.25, 0.09, 'triangle', 0.08, 0.065);
    this.playTone(783.99, 0.13, 'triangle', 0.08, 0.13);
    this.playTone(1046.5, 0.2, 'sine', 0.085, 0.2);
  }

  public playExamPass() {
    this.playTone(659.25, 0.09, 'sine', 0.07, 0);
    this.playTone(987.77, 0.16, 'sine', 0.075, 0.07);
  }

  public playExamFail() {
    this.playTone(349.23, 0.12, 'triangle', 0.065, 0);
    this.playTone(293.66, 0.16, 'triangle', 0.06, 0.1);
  }

  public playGraduate() {
    this.playTone(587.33, 0.09, 'sine', 0.065, 0);
    this.playTone(880, 0.12, 'sine', 0.07, 0.07);
    this.playTone(1174.66, 0.19, 'sine', 0.075, 0.14);
  }
}

export const academyAudio = new AcademyAudioEngine();
