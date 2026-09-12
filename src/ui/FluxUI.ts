import Artplayer from 'artplayer';
import { Icons } from './icons';
import './styles/main.css';

/**
 * One control bar along the bottom, built out of Artplayer's own control slots.
 *
 * The first version of this put the bar in a custom layer and pinned the
 * progress bar above it with `bottom: var(--flux-bar-h)`. That worked only for
 * as long as a CSS variable and a rendered height agreed, and nothing enforced
 * that they did — change the padding and the seek line floats off the bar.
 *
 * Artplayer already stacks `.art-progress` above `.art-controls` inside
 * `.art-bottom`. Adding controls to its left and right slots puts them in that
 * stack, so the seek line sits on the bar because of the document structure
 * rather than because two numbers were kept in step by hand. Auto-hide, z-order
 * and pointer handling come along with it.
 *
 * Transport and position on the left, everything that changes how you are
 * watching on the right. The same bar in fullscreen and out — only the scale
 * changes, so there is nothing to relearn when the picture gets bigger.
 */
export function FluxUI(art: Artplayer) {
  // Artplayer's own versions would otherwise sit alongside these rather than
  // instead of them.
  const defaults = ['playAndPause', 'volume', 'time', 'setting', 'pip', 'fullscreen', 'fullscreenWeb'];
  defaults.forEach(item => {
    try { art.controls.remove(item); } catch (e) {}
  });

  /** Every control is the same 36px box; only the glyph differs. */
  const btn = (cls: string, html: string) =>
    `<div class="flux-btn ${cls}">${html}</div>`;

  // --- LEFT: transport and position -------------------------------------

  art.controls.add({
    name: 'flux-play',
    position: 'left',
    index: 10,
    html: btn('flux-play', Icons.play),
    mounted: ($el) => {
      const icon = $el.querySelector('.flux-play');
      if (!icon) return;
      art.on('video:play', () => { icon.innerHTML = Icons.pause; });
      art.on('video:pause', () => { icon.innerHTML = Icons.play; });
    },
    click: () => art.toggle(),
  });

  art.controls.add({
    name: 'flux-volume',
    position: 'left',
    index: 20,
    html: `
      <div class="flux-volume-wrapper">
        <div class="flux-btn flux-volume-btn">${Icons.volume}</div>
        <div class="flux-volume-slider-container">
          <input type="range" class="flux-volume-slider" min="0" max="1" step="0.05" value="${art.volume}">
        </div>
      </div>
    `,
    mounted: ($el) => {
      const volBtn = $el.querySelector('.flux-volume-btn');
      const slider = $el.querySelector('.flux-volume-slider') as HTMLInputElement | null;

      const paint = () => {
        if (!slider) return;
        const pct = (art.muted ? 0 : art.volume) * 100;
        slider.value = art.volume.toString();
        slider.style.setProperty('--vol-percent', `${pct}%`);
      };

      art.on('video:volumechange', () => {
        if (volBtn) volBtn.innerHTML = art.muted || art.volume === 0 ? Icons.mute : Icons.volume;
        paint();
      });
      paint();

      volBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        // The slider is revealed on hover, which a touch device cannot do — so
        // a tap opens it as well as toggling mute.
        volBtn.closest('.flux-volume-wrapper')?.classList.toggle('is-expanded');
        art.muted = !art.muted;
      });

      if (slider) {
        slider.addEventListener('input', () => {
          art.volume = parseFloat(slider.value);
          if (art.volume > 0) art.muted = false;
          paint();
        });
        slider.addEventListener('click', (e) => e.stopPropagation());

        /*
         * Dragging is not inactivity, but Artplayer counts it as such and hides
         * the bar out from under the cursor mid-drag.
         */
        const hold = () => { (art as any).autoHide = false; };
        const release = () => { (art as any).autoHide = true; };
        slider.addEventListener('mousedown', hold);
        slider.addEventListener('touchstart', hold);
        window.addEventListener('mouseup', release);
        window.addEventListener('touchend', release);
      }
    },
  });

  art.controls.add({
    name: 'flux-time',
    position: 'left',
    index: 30,
    html: `<span class="flux-time"><span class="flux-current">00:00</span> / <span class="flux-total">00:00</span></span>`,
    mounted: ($el) => {
      const current = $el.querySelector('.flux-current');
      const total = $el.querySelector('.flux-total');
      const update = () => {
        if (current) current.textContent = Artplayer.utils.secondToTime(art.currentTime);
        if (total) total.textContent = Artplayer.utils.secondToTime(art.duration);
      };
      art.on('video:timeupdate', update);
      art.on('video:loadedmetadata', update);
      update();
    },
  });

  // --- RIGHT: how you are watching --------------------------------------

  art.controls.add({
    name: 'flux-rewind',
    position: 'right',
    index: 10,
    html: btn('flux-skip', `${Icons.rewind}<span class="skip-val">10</span>`),
    click: () => { art.currentTime = Math.max(0, art.currentTime - 10); },
  });

  art.controls.add({
    name: 'flux-forward',
    position: 'right',
    index: 20,
    html: btn('flux-skip', `${Icons.forward}<span class="skip-val">10</span>`),
    click: () => { art.currentTime = Math.min(art.duration, art.currentTime + 10); },
  });

  art.controls.add({
    name: 'flux-quality',
    position: 'right',
    index: 30,
    html: `
      <div class="flux-quality-wrapper">
        <div class="flux-btn flux-quality-btn">${Icons.settings}</div>
        <div class="flux-quality-menu"></div>
      </div>
    `,
    mounted: ($el) => {
      const wrapper = $el.querySelector('.flux-quality-wrapper');
      const button = $el.querySelector('.flux-quality-btn');
      const menu = $el.querySelector('.flux-quality-menu');

      button?.addEventListener('click', (e) => {
        e.stopPropagation();
        const items = menu?.querySelectorAll('.flux-quality-item');
        if (items && items.length > 1) wrapper?.classList.toggle('is-open');
      });
      window.addEventListener('click', () => wrapper?.classList.remove('is-open'));

      const rebuild = () => {
        if (!menu) return;

        let html = '';
        const hls = (art as any).hls;

        if (hls?.levels?.length) {
          // Only the highest level is offered: it is the one confirmed to play.
          let best = 0;
          let maxHeight = 0;
          hls.levels.forEach((level: any, i: number) => {
            if (level.height > maxHeight) {
              maxHeight = level.height;
              best = i;
            }
          });
          const level = hls.levels[best];
          const label = level.name || (level.height ? `${level.height}P` : 'HD');
          html = `<div class="flux-quality-item is-active" data-level="${best}">${label}</div>`;
        } else if (art.option.quality?.length) {
          art.option.quality.forEach((item: any) => {
            const active = art.option.url === item.url;
            html += `<div class="flux-quality-item ${active ? 'is-active' : ''}" data-url="${item.url}">${item.html}</div>`;
          });
        }

        menu.innerHTML = html;

        const items = menu.querySelectorAll('.flux-quality-item');
        wrapper?.classList.toggle('no-menu', items.length <= 1);

        items.forEach(item => {
          item.addEventListener('click', (e) => {
            e.stopPropagation();
            const level = (item as HTMLElement).dataset.level;
            const url = (item as HTMLElement).dataset.url;

            if (level !== undefined && hls) {
              art.loading.show = true;
              (art as any).container.classList.add('flux-is-loading');
              hls.currentLevel = parseInt(level);
            } else if (url) {
              art.loading.show = true;
              (art as any).container.classList.add('flux-is-loading');
              art.switchQuality(url);
            }

            wrapper?.classList.remove('is-open');
            rebuild();
          });
        });
      };

      art.on('ready', rebuild);
      art.on('video:loadedmetadata', rebuild);
    },
  });

  art.controls.add({
    name: 'flux-pip',
    position: 'right',
    index: 40,
    html: btn('flux-pip', Icons.pip),
    mounted: ($el) => {
      // A button that silently does nothing is worse than one that is absent.
      if (!(document as any).pictureInPictureEnabled) {
        ($el as HTMLElement).style.display = 'none';
      }
    },
    click: () => {
      try { (art as any).pip = !(art as any).pip; } catch (e) {}
    },
  });

  art.controls.add({
    name: 'flux-fullscreen',
    position: 'right',
    index: 50,
    html: btn('flux-fullscreen-btn', Icons.fullscreen),
    mounted: ($el) => {
      const icon = $el.querySelector('.flux-fullscreen-btn');
      art.on('fullscreen', (state) => {
        if (icon) icon.innerHTML = state ? Icons.exitFullscreen : Icons.fullscreen;
      });
    },
    click: () => { art.fullscreen = !art.fullscreen; },
  });

  // --- Orientation -------------------------------------------------------

  const lockLandscape = () => {
    const orientation = screen.orientation as any;
    orientation?.lock?.('landscape').catch(() => {
      // Unsupported, or called without a user gesture. Not worth reporting.
    });
  };

  art.on('ready', lockLandscape);
  art.on('video:play', lockLandscape);
  art.on('fullscreen', (state) => {
    const orientation = screen.orientation as any;
    if (state) lockLandscape();
    else orientation?.unlock?.();
  });

  return {
    name: 'FluxUI',
  };
}
