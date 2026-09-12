import Artplayer from 'artplayer';
import Hls from 'hls.js';
import { EventEmitter } from 'eventemitter3';
import { FluxUI } from '../ui/FluxUI';
import { Icons } from '../ui/icons';
import { AnalyticsManager } from './Analytics';
import type { FluxPlayerOptions, FluxEvents } from '../types';

/**
 * The accent, for the places CSS cannot reach.
 *
 * Artplayer takes its `theme` as a string at construction and the console badge
 * is inline style, so neither can read the `--color-flux-lime` token in
 * main.css. Those two are the only reasons this literal exists; everything that
 * can be styled in CSS is styled there. Keep the two in step when changing it.
 */
export const FLUX_ACCENT = '#7ccf00';

export class FluxPlayer extends EventEmitter<FluxEvents> {
  public art: Artplayer;
  private hls: Hls | null = null;
  private analytics: AnalyticsManager | null = null;

  constructor(options: FluxPlayerOptions) {
    super();

    const { container, url, ...artOptions } = options;
    
    // Add loading class immediately if it's HLS to show the loader during init
    if (url.toLowerCase().includes('.m3u8') && container instanceof HTMLElement) {
        container.classList.add('flux-is-loading');
    }

    // 1. Force-Inject Essential Global Styles (Clean Slate)
    if (!document.getElementById('flux-master-style')) {
      const style = document.createElement('style');
      style.id = 'flux-master-style';
      style.innerHTML = `
        /*
         * Only the rules that have to be global. The progress bar and the
         * notice were also declared here in the old accent, losing every time
         * to the higher-specificity rules in main.css that already style them
         * -- so they were dead weight carrying a colour that had to be kept in
         * step with a file it never affected. They live in main.css now.
         */
        .art-video-container { background: #000 !important; }
        .art-controls { background: transparent !important; background-image: none !important; }
      `;
      document.head.appendChild(style);
    }

    // 2. Initialize with "Clean Slate" (No default controls)
    this.art = new Artplayer({
      ...artOptions,
      container,
      url,
      theme: FLUX_ACCENT,
      autoSize: true,
      fullscreenWeb: true,
      muted: false,
      volume: 1,
      setting: true,
      playbackRate: true,
      aspectRatio: true,
      controls: [], // THE MASTER SWITCH: Disables all default Artplayer UI buttons
      icons: {
        loading: Icons.loader,
        state: Icons.play,
        indicator: '<div style="width: 12px; height: 12px; background: #00FFFF; border-radius: 50%;"></div>',
        play: Icons.play,
        pause: Icons.pause,
        volume: Icons.volume,
        volumeClose: Icons.mute,
        setting: Icons.settings,
        pip: Icons.pip,
        fullscreenOn: Icons.fullscreen,
        fullscreenOff: Icons.exitFullscreen,
      },
      plugins: [
        FluxUI,
        ...(artOptions.plugins || [])
      ],
      customType: {
        m3u8: (video: HTMLMediaElement, url: string, art: Artplayer) => {
          this.handleHls(video, url, art);
        },
      },
    });

    this.art.on('ready', () => {
      // 3. Branded Console Mark
      console.log(
        // Second copy of the version, kept in step with package.json by hand.
        // It has already drifted once; a define in vite.config would end that.
        `%c FluxPlayer %c v2.0.0 %c https://github.com/kinyafilms0/fluxplayer `,
        `background: ${FLUX_ACCENT}; padding: 2px; border-radius: 3px 0 0 3px; color: #000; font-weight: bold;`,
        'background: #35495e; padding: 2px; color: #fff;',
        `background: transparent; padding: 2px; color: ${FLUX_ACCENT};`
      );
      console.log('FLUX: Clean Slate Active');
    });

    if (options.analytics?.enabled) {
      this.analytics = new AnalyticsManager(this.art, options.analytics);
    }

    this.initEvents();
  }

  private handleHls(video: HTMLMediaElement, url: string, art: Artplayer) {
    if (Hls.isSupported()) {
      if (this.hls) this.hls.destroy();
      const hls = new Hls({
        enableWorker: true,
        // Increase retries and add delays for better stability on Bunny.net/CDNs
        manifestLoadingMaxRetry: 6,
        levelLoadingMaxRetry: 4,
        levelLoadingRetryDelay: 2000,
        manifestLoadingRetryDelay: 2000,
        xhrSetup: (xhr) => {
          xhr.withCredentials = false;
        },
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) {
          switch (data.type) {
            case Hls.ErrorTypes.NETWORK_ERROR:
              // Only restart if the master manifest or a critical segment fails
              if (data.details === Hls.ErrorDetails.MANIFEST_LOAD_ERROR) {
                console.error('FluxPlayer: Fatal manifest load error');
                art.notice.show = 'Network Error: Failed to load playlist';
                this.setLoading(false);
              } else {
                console.warn('FluxPlayer: Fatal network error, attempting recovery...');
                hls.startLoad();
              }
              break;
            case Hls.ErrorTypes.MEDIA_ERROR:
              console.warn('FluxPlayer: Fatal media error, attempting recovery...');
              hls.recoverMediaError();
              break;
            default:
              console.error('FluxPlayer: Unrecoverable error', data);
              hls.destroy();
              break;
          }
        }

        // Handle Level Load Errors (404 on specific quality)
        if (data.details === Hls.ErrorDetails.LEVEL_LOAD_ERROR && data.level !== undefined) {
          const level = hls.levels[data.level];
          const label = level ? (level.name || level.height + 'P') : 'Unknown';
          
          console.warn(`FluxPlayer: Quality level "${label}" failed to load (404).`);
          
          if (hls.levels.length <= 1) {
            art.notice.show = `Quality ${label} unavailable`;
          }
        }
      });

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (hls.levels.length > 0) {
          // Find the highest quality level (by height or bandwidth)
          let highestLevelIndex = 0;
          let maxHeight = 0;
          
          hls.levels.forEach((level, index) => {
            if (level.height > maxHeight) {
              maxHeight = level.height;
              highestLevelIndex = index;
            }
          });

          console.log(`FluxPlayer: Locking to highest quality level: ${maxHeight}P (Level ${highestLevelIndex})`);
          // Use currentLevel instead of startLevel to LOCK the quality and disable ABR
          hls.currentLevel = highestLevelIndex;
        }
      });
      
      hls.on(Hls.Events.LEVEL_LOADED, () => {
        // Removal is handled by video:canplay event for consistency
      });

      this.setLoading(true);
      hls.loadSource(url);
      hls.attachMedia(video);
      this.hls = hls;
      (art as any).hls = hls;
      art.on('destroy', () => hls.destroy());
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      this.setLoading(true);
      video.src = url;
      art.on('video:loadedmetadata', () => {
        this.setLoading(false);
      });
    }
  }

  private setLoading(show: boolean) {
    this.art.loading.show = show;
    const container = (this.art as any).container;
    const player = this.art.template.$container;
    
    if (show) {
      if (container instanceof HTMLElement) container.classList.add('flux-is-loading');
      if (player && 'classList' in player) (player as any).classList.add('flux-is-loading');
    } else {
      if (container instanceof HTMLElement) container.classList.remove('flux-is-loading');
      if (player && 'classList' in player) (player as any).classList.remove('flux-is-loading');
    }
  }

  private initEvents() {
    this.art.on('video:play', () => this.emit('play'));
    this.art.on('video:pause', () => this.emit('pause'));
    this.art.on('video:ended', () => this.emit('ended'));
    this.art.on('video:canplay', () => {
      this.setLoading(false);
    });
    this.art.on('video:timeupdate', () => {
      this.emit('timeupdate', {
        currentTime: this.art.currentTime,
        duration: this.art.duration,
      });
    });
    this.art.on('error', (error) => this.emit('error', error));
    this.art.on('analytics:event', (payload) => this.emit('analytics:event', payload));
  }

  public play() { this.art.play(); }
  public pause() { this.art.pause(); }
  public seek(time: number) { this.art.currentTime = time; }

  /**
   * Get current playback time in seconds
   */
  get currentTime(): number {
    return this.art.currentTime;
  }

  /**
   * Get total video duration in seconds
   */
  get duration(): number {
    return this.art.duration;
  }
  public destroy() {
    this.art.destroy();
    if (this.hls) this.hls.destroy();
    if (this.analytics) this.analytics.destroy();
  }
}
