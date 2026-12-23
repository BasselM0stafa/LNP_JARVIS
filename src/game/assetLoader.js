/**
 * Preloads and rasterizes custom 2D cartoon SVG sprites from /assets/ into
 * offscreen canvases for ultra-fast drawImage() blitting at 60 FPS.
 * Zero per-frame SVG decoding or live SVG filter overhead.
 */

const ASSET_MANIFEST = [
  { key: 'jarvisFace', url: '/assets/jarvis-face.png', w: 160, h: 160, cropSquare: true },
  { key: 'jarvisMc3', url: '/assets/jarvis-mc3-body.svg', w: 120, h: 120 },
  { key: 'jarvisDogim4', url: '/assets/jarvis-dogim4-body.svg', w: 120, h: 120 },
  { key: 'muscleTile', url: '/assets/muscle-tile.svg', w: 256, h: 96 },
  { key: 'spikeReceptor', url: '/assets/spike-receptor.svg', w: 80, h: 80 },
  { key: 'gagStrip', url: '/assets/gag-strip.svg', w: 128, h: 32 },
  { key: 'syringeBarrel', url: '/assets/syringe-barrel.svg', w: 240, h: 100 },
  { key: 'portalSlow', url: '/assets/portal-slow.svg', w: 80, h: 140 },
  { key: 'portalNormal', url: '/assets/portal-normal.svg', w: 80, h: 140 },
  { key: 'portalTurbo', url: '/assets/portal-turbo.svg', w: 88, h: 140 },
  { key: 'jumpOrb', url: '/assets/jump-orb.svg', w: 80, h: 80 },
  { key: 'saturationOrb', url: '/assets/saturation-orb.svg', w: 96, h: 96 },
  { key: 'valveLeaf', url: '/assets/valve-leaf.svg', w: 44, h: 120 },
  { key: 'lymphCapillary', url: '/assets/lymph-capillary.svg', w: 180, h: 180 },
];

export class AssetLoader {
  constructor() {
    this.cache = new Map();
    this.ready = false;
    this.progress = 0;
    this.loadedCount = 0;
    this.totalCount = ASSET_MANIFEST.length;
    this.listeners = new Set();
  }

  onProgress(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  emit() {
    const info = {
      ready: this.ready,
      progress: this.progress,
      loadedCount: this.loadedCount,
      totalCount: this.totalCount,
    };
    this.listeners.forEach((cb) => cb(info));
  }

  loadAll() {
    const base = typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL
      ? import.meta.env.BASE_URL
      : '/';
    const prefix = base.endsWith('/') ? base.slice(0, -1) : base;

    const tasks = ASSET_MANIFEST.map((entry) => this.loadOne(entry, prefix));
    return Promise.all(tasks).then(() => {
      this.ready = true;
      this.progress = 1;
      this.emit();
      return this.cache;
    });
  }

  loadOne(entry, prefix) {
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';

      img.onload = () => {
        try {
          const off = document.createElement('canvas');
          // Supersample 1.5x–2x into offscreen bitmap for crisp Retina/DPR blits
          const scale = entry.key === 'muscleTile' ? 1 : 1.5;
          off.width = Math.round(entry.w * scale);
          off.height = Math.round(entry.h * scale);
          const ctx = off.getContext('2d');
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          if (entry.cropSquare && img.naturalWidth > 0 && img.naturalHeight > 0) {
            const side = Math.min(img.naturalWidth, img.naturalHeight);
            const sx = (img.naturalWidth - side) * 0.5;
            const sy = (img.naturalHeight - side) * 0.5;
            ctx.drawImage(img, sx, sy, side, side, 0, 0, off.width, off.height);
          } else {
            ctx.drawImage(img, 0, 0, off.width, off.height);
          }
          this.cache.set(entry.key, off);
        } catch {
          // Gracefully fall back to procedural cel-shaded draw if canvas blit fails
        }
        this.loadedCount += 1;
        this.progress = this.loadedCount / this.totalCount;
        this.emit();
        resolve();
      };

      img.onerror = () => {
        this.loadedCount += 1;
        this.progress = this.loadedCount / this.totalCount;
        this.emit();
        resolve();
      };

      img.src = `${prefix}${entry.url}`;
    });
  }

  get(key) {
    return this.cache.get(key) || null;
  }
}
