// Afterglow v0.3.0 — an audio-reactive backdrop / visualizer custom app for Spicetify.
// Install: put manifest.json + index.js in CustomApps/afterglow, then run
//   spicetify config custom_apps afterglow
//   spicetify apply

const AfterglowApp = (() => {
  const R = Spicetify.React;
  const h = R.createElement;
  const { useState, useEffect, useRef } = R;

  const VERSION = "0.3.0";
  const STORE_KEY = "afterglow:settings";
  const IMG_KEY = "afterglow:image";
  const BG_IMG_KEY = "afterglow:bgimage";
  const PRESET_KEY = "afterglow:presets";

  const DEFAULTS = {
    // waves
    waveStyle: "rings",       // rings | spectrum | both | none
    sensitivity: 1,
    smoothing: 0.25,          // how quickly visuals follow the music
    ringCount: 5,
    ringSpacing: 26,
    thickness: 3,
    ringStyle: "wave",        // wave | spikes | dotted | dashed
    ringSpin: 1,
    ringGlow: 1,
    // spectrum
    spectrumWidth: 0.86,      // fraction of screen width
    spectrumBars: 64,
    spectrumHeight: 0.3,
    spectrumGap: 3,
    spectrumPos: "bottom",    // bottom | middle | top
    spectrumShape: "bars",    // bars | rounded | dots | line
    spectrumMirror: true,
    spectrumReflect: true,
    // colors
    colorMode: "album",       // album | rainbow | single | gradient
    singleColor: "#8b5cf6",
    secondColor: "#22d3ee",
    saturation: 1,
    hueShift: 0,              // degrees per second
    // centerpiece
    center: "album",          // album | vinyl | orb | title | custom | none
    centerSize: 220,
    spinArt: true,
    centerPulse: 1,
    centerGlow: true,
    // background
    background: "album",      // album | gradient | custom | solid
    bgBlur: 48,
    bgDim: 0.55,
    fxAurora: true,
    fxWarp: false,
    fxRipples: false,
    fxBeams: false,
    fxGrid: false,
    fxTunnel: false,
    bgFxIntensity: 1,
    beatFlash: true,
    shake: false,
    vignette: true,
    grain: false,
    // particles
    particles: "dust",        // none | dust | snow | rain | stars | sparkles | embers | fireflies | petals | bubbles | notes | confetti
    particleCount: 70,
    particleSize: 1,
    particleSpeed: 1,
    particleBurst: false,
    // interface
    showInfo: true,
    showControls: true,
    uiHideDelay: 2.5,
  };

  const FX_OFF = { fxAurora: false, fxWarp: false, fxRipples: false, fxBeams: false, fxGrid: false, fxTunnel: false };
  const BUILTIN_PRESETS = {
    "Chill": { ...FX_OFF, fxAurora: true, bgFxIntensity: 0.8, particles: "dust", beatFlash: false, center: "album", spinArt: true },
    "Party": {
      ...FX_OFF, fxAurora: true, fxRipples: true, fxBeams: true, waveStyle: "both", colorMode: "rainbow",
      particles: "confetti", particleBurst: true, beatFlash: true, shake: true, sensitivity: 1.4,
    },
    "Synthwave": {
      ...FX_OFF, fxGrid: true, background: "solid", colorMode: "gradient", singleColor: "#ff2bd6", secondColor: "#22d3ee",
      waveStyle: "spectrum", spectrumShape: "rounded", spectrumPos: "top", spectrumReflect: false,
      center: "vinyl", particles: "stars", grain: true,
    },
    "Cosmic": {
      ...FX_OFF, fxWarp: true, fxAurora: true, background: "solid", center: "orb",
      ringStyle: "dotted", particles: "sparkles", particleBurst: true,
    },
    "Hyperspace": { ...FX_OFF, fxTunnel: true, fxWarp: true, center: "title", ringStyle: "spikes", particles: "embers", shake: true },
    "Minimal": {
      ...FX_OFF, particles: "none", beatFlash: false, ringCount: 2, ringGlow: 0.4, spinArt: false,
      showControls: false, centerGlow: false,
    },
  };

  const lsGet = (k) => { try { return Spicetify.LocalStorage.get(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { Spicetify.LocalStorage.set(k, v); return true; } catch (e) { return false; } };

  const loadSettings = () => {
    try {
      const raw = lsGet(STORE_KEY);
      if (!raw) return { ...DEFAULTS };
      const p = JSON.parse(raw);
      // settings from v0.2 used one bgFx value
      if (typeof p.bgFx === "string" && p.fxAurora === undefined) {
        const m = p.bgFx;
        Object.assign(p, { fxAurora: m === "aurora" || m === "all", fxWarp: m === "warp" || m === "all", fxRipples: m === "ripples" || m === "all" });
      }
      delete p.bgFx;
      return { ...DEFAULTS, ...p };
    } catch (e) {
      return { ...DEFAULTS };
    }
  };
  const saveSettings = (s) => lsSet(STORE_KEY, JSON.stringify(s));
  const loadPresets = () => { try { return JSON.parse(lsGet(PRESET_KEY) || "{}"); } catch (e) { return {}; } };

  // ---------- math / color helpers ----------
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (x) => x * x * (3 - 2 * x);
  const lerpHue = (a, b, t) => {
    const d = ((b - a + 540) % 360) - 180;
    return (a + d * t + 360) % 360;
  };

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let hh = 0, s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) hh = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) hh = (b - r) / d + 2;
      else hh = (r - g) / d + 4;
      hh *= 60;
    }
    return [hh, s * 100, l * 100];
  }

  function hexToHsl(hex) {
    let c = String(hex || "#888888").replace("#", "");
    if (c.length === 3) c = c.split("").map((x) => x + x).join("");
    const n = parseInt(c.slice(0, 6), 16) || 0;
    return rgbToHsl((n >> 16) & 255, (n >> 8) & 255, n & 255);
  }

  // Pull the dominant colors straight from the album cover pixels.
  function extractPalette(url) {
    return new Promise((resolve) => {
      if (!url) return resolve(null);
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const N = 48;
          const c = document.createElement("canvas");
          c.width = c.height = N;
          const x = c.getContext("2d");
          x.drawImage(img, 0, 0, N, N);
          const d = x.getImageData(0, 0, N, N).data;
          const buckets = Array.from({ length: 18 }, () => ({ w: 0, hx: 0, hy: 0, s: 0, l: 0 }));
          let grayW = 0, grayL = 0;
          for (let i = 0; i < d.length; i += 4) {
            const [hh, s, l] = rgbToHsl(d[i], d[i + 1], d[i + 2]);
            if (l < 7 || l > 96) continue;
            if (s < 14) { grayW++; grayL += l; continue; }
            const w = (s / 100) * (1 - Math.abs(l - 50) / 70);
            const b = buckets[Math.floor(hh / 20) % 18];
            const a = (hh * Math.PI) / 180;
            b.w += w; b.hx += Math.cos(a) * w; b.hy += Math.sin(a) * w;
            b.s += s * w; b.l += l * w;
          }
          const sorted = buckets.filter((b) => b.w > 0).sort((a, b) => b.w - a.w);
          const top = sorted.length ? sorted[0].w : 0;
          if (!sorted.length || top < grayW * 0.04) {
            const gl = grayW ? grayL / grayW : 60;
            return resolve([[0, 0, clamp(gl + 15, 55, 85)], [0, 0, 50], [0, 0, 70]]);
          }
          const pal = sorted
            .filter((b) => b.w >= top * 0.12)
            .slice(0, 4)
            .map((b) => [((Math.atan2(b.hy, b.hx) * 180) / Math.PI + 360) % 360, b.s / b.w, b.l / b.w]);
          if (pal.length === 1) {
            const [ph, ps, pl] = pal[0];
            pal.push([(ph + 18) % 360, ps, clamp(pl + 15, 0, 90)], [(ph + 342) % 360, ps, clamp(pl - 10, 10, 90)]);
          }
          resolve(pal);
        } catch (e) {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  function makeColorAt(s, t) {
    const c1 = hexToHsl(s.singleColor), c2 = hexToHsl(s.secondColor);
    const pal = engine.palette;
    const shift = (t * s.hueShift) % 360;
    return (x, a) => {
      let hh, sat, l;
      x = clamp(x, 0, 1);
      if (s.colorMode === "rainbow") {
        hh = x * 300 + t * 25; sat = 85; l = 62;
      } else if (s.colorMode === "single") {
        [hh, sat] = c1; l = clamp(c1[2] + (x - 0.5) * 24, 15, 88);
      } else if (s.colorMode === "gradient") {
        hh = lerpHue(c1[0], c2[0], x); sat = lerp(c1[1], c2[1], x); l = clamp(lerp(c1[2], c2[2], x), 30, 80);
      } else {
        // real cover colors only — blending hues would invent colors not on the cover
        const c = pal[Math.min(pal.length - 1, Math.round(x * (pal.length - 1)))];
        hh = c[0]; sat = Math.min(100, c[1] * 1.15); l = clamp(c[2], 50, 74);
      }
      hh = (((hh + shift) % 360) + 360) % 360;
      return `hsla(${hh.toFixed(1)},${clamp(sat * s.saturation, 0, 100).toFixed(1)}%,${l.toFixed(1)}%,${clamp(a, 0, 1).toFixed(3)})`;
    };
  }

  // ---------- track helpers ----------
  const currentItem = () => {
    const d = Spicetify.Player.data;
    return d ? d.item || d.track : null;
  };

  function trackInfo() {
    const it = currentItem();
    const md = (it && it.metadata) || {};
    const raw = md.image_xlarge_url || md.image_large_url || md.image_url || "";
    const art = raw.startsWith("spotify:image:") ? "https://i.scdn.co/image/" + raw.slice(14) : raw;
    return { uri: it ? it.uri : null, title: md.title || (it && it.name) || "", artist: md.artist_name || "", art };
  }

  function findIdx(arr, t) {
    let lo = 0, hi = arr.length - 1, ans = -1;
    while (lo <= hi) {
      const m = (lo + hi) >> 1;
      if (arr[m].start <= t) { ans = m; lo = m + 1; } else hi = m - 1;
    }
    return ans;
  }

  function bandAt(b, x) {
    const f = (((x % 1) + 1) % 1) * b.length;
    const i = Math.floor(f) % b.length, j = (i + 1) % b.length;
    return lerp(b[i], b[j], smooth(f - Math.floor(f)));
  }

  function synth(t, playing) {
    const m = playing ? 1 : 0.2;
    const beatLen = 60 / 112;
    const ph = (t % beatLen) / beatLen;
    const bands = [];
    for (let i = 0; i < 12; i++) bands.push(0.5 + 0.5 * Math.sin(t * (0.7 + i * 0.13) + i));
    return { level: m * (0.45 + 0.15 * Math.sin(t * 0.8)), beat: m * Math.exp(-ph * 5) * 0.7, beatIdx: playing ? Math.floor(t / beatLen) : -1, bands };
  }

  // ---------- audio engine (shared across mounts) ----------
  const engine = {
    data: null, uri: null, base: 0, stamp: 0, lastSync: 0,
    palette: [[262, 80, 64], [200, 80, 58], [320, 75, 62]],

    async onSong() {
      const info = trackInfo();
      const uri = info.uri;
      this.uri = uri;
      this.data = null;
      this.sync();
      let pal = await extractPalette(info.art);
      if (!pal && uri && uri.startsWith("spotify:track:")) {
        try {
          const c = await Spicetify.colorExtractor(uri);
          const cols = [c.VIBRANT, c.LIGHT_VIBRANT, c.PROMINENT, c.DARK_VIBRANT]
            .filter((x) => typeof x === "string" && x.startsWith("#")).map(hexToHsl);
          if (cols.length) pal = cols.length > 1 ? cols : [cols[0], cols[0]];
        } catch (e) {}
      }
      if (this.uri === uri && pal) this.palette = pal;
      if (!uri || !uri.startsWith("spotify:track:")) return;
      try {
        const d = await Spicetify.getAudioData(uri);
        if (this.uri === uri && d && d.segments) this.data = d;
      } catch (e) {
        console.warn("[afterglow] audio analysis unavailable, using ambient mode", e);
      }
    },

    sync() { this.base = Spicetify.Player.getProgress() || 0; this.stamp = performance.now(); },

    time() {
      const now = performance.now();
      if (now - this.lastSync > 1000) { this.sync(); this.lastSync = now; }
      return (Spicetify.Player.isPlaying() ? this.base + (now - this.stamp) : this.base) / 1000;
    },

    sample(t) {
      const d = this.data;
      const playing = Spicetify.Player.isPlaying();
      if (!d || !d.segments || !d.segments.length) return synth(t, playing);
      const segs = d.segments;
      const i = findIdx(segs, t);
      if (i < 0) return { level: 0, beat: 0, beatIdx: -1, bands: new Array(12).fill(0) };
      const s = segs[i], n = segs[i + 1];
      const lt = t - s.start;
      const peakT = Math.max(s.loudness_max_time || 0, 0.001);
      let db;
      if (lt < peakT) db = lerp(s.loudness_start, s.loudness_max, lt / peakT);
      else {
        const end = n ? n.loudness_start : (s.loudness_end ?? s.loudness_start);
        db = lerp(s.loudness_max, end, clamp((lt - peakT) / Math.max(s.duration - peakT, 0.001), 0, 1));
      }
      const level = Math.pow(clamp((db + 40) / 40, 0, 1), 1.5);
      const u = clamp(lt / Math.max(s.duration, 0.001), 0, 1);
      const p0 = s.pitches || [], p1 = (n && n.pitches) || p0;
      const bands = new Array(12);
      for (let k = 0; k < 12; k++) bands[k] = lerp(p0[k] || 0, p1[k] || 0, u);
      let beat = 0;
      const bs = d.beats || [];
      const j = findIdx(bs, t);
      if (j >= 0) beat = Math.exp(-(t - bs[j].start) * 7) * (0.4 + 0.6 * (bs[j].confidence ?? 1));
      const m = playing ? 1 : 0.25;
      return { level: level * m, beat: beat * m, beatIdx: playing ? j : -1, bands };
    },
  };

  // ---------- foreground drawing ----------
  function drawRings(ctx, W, H, s, sm, t, colorAt) {
    const cx = W / 2, cy = H / 2;
    const n = Math.max(1, s.ringCount);
    ctx.lineWidth = s.thickness;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    for (let r = n - 1; r >= 0; r--) {
      const radius = s.centerSize / 2 + 18 + r * s.ringSpacing * (1 + sm.level * 0.25) + sm.beat * 10 * s.sensitivity;
      const amp = (10 + r * 6) * s.sensitivity;
      const rot = t * 0.15 * s.ringSpin * (r % 2 ? 1 : -1) + r * 0.9;
      const x = n > 1 ? r / (n - 1) : 0;
      const col = colorAt(x, clamp(0.95 - (r / n) * 0.6, 0.15, 1));
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
      if (s.ringGlow > 0) { ctx.shadowColor = colorAt(x, 0.8); ctx.shadowBlur = (8 + sm.beat * 18) * s.ringGlow; }
      else ctx.shadowBlur = 0;

      if (s.ringStyle === "spikes") {
        const pts = 96;
        ctx.beginPath();
        for (let k = 0; k < pts; k++) {
          const a = (k / pts) * Math.PI * 2;
          const v = bandAt(sm.bands, (a + rot) / (Math.PI * 2));
          const len = 2 + Math.max(0, v - 0.15) * amp * 2.2 * (0.3 + sm.level);
          ctx.moveTo(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
          ctx.lineTo(cx + Math.cos(a) * (radius + len), cy + Math.sin(a) * (radius + len));
        }
        ctx.stroke();
        continue;
      }

      const pts = s.ringStyle === "dotted" ? 90 : 160;
      const P = [];
      for (let k = 0; k <= pts; k++) {
        const a = (k / pts) * Math.PI * 2;
        const v = bandAt(sm.bands, (a + rot) / (Math.PI * 2));
        const d = (v - 0.3) * amp * (0.3 + sm.level) + Math.sin(a * 6 + t * 2 + r) * 2 * sm.level;
        P.push(cx + Math.cos(a) * (radius + d), cy + Math.sin(a) * (radius + d));
      }
      if (s.ringStyle === "dotted") {
        const rad = Math.max(1, s.thickness * 0.7);
        ctx.beginPath();
        for (let k = 0; k < P.length - 2; k += 2) {
          ctx.moveTo(P[k] + rad, P[k + 1]);
          ctx.arc(P[k], P[k + 1], rad, 0, Math.PI * 2);
        }
        ctx.fill();
      } else {
        if (s.ringStyle === "dashed") ctx.setLineDash([12, 9]);
        ctx.beginPath();
        for (let k = 0; k < P.length; k += 2) { if (k) ctx.lineTo(P[k], P[k + 1]); else ctx.moveTo(P[k], P[k + 1]); }
        ctx.closePath();
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.shadowBlur = 0;
  }

  function drawSpectrum(ctx, W, H, s, sm, t, colorAt, bottomPad) {
    const bars = Math.max(8, Math.round(s.spectrumBars / 2) * 2);
    const gap = s.spectrumGap;
    const total = W * s.spectrumWidth;
    const step = total / bars;
    const bw = Math.max(1, step - gap);
    const left = (W - total) / 2;
    const maxH = H * s.spectrumHeight * s.sensitivity;
    const half = bars / 2;
    const items = [];
    for (let k = 0; k < bars; k++) {
      let x01;
      if (s.spectrumMirror) x01 = (k < half ? half - 1 - k : k - half) / Math.max(1, half - 1);
      else x01 = k / (bars - 1);
      const v = bandAt(sm.bands, x01 * 0.999) * (0.35 + sm.level) + sm.beat * 0.15 * (1 - x01);
      items.push({ x: left + k * step + gap / 2, x01, bh: Math.max(3, clamp(v, 0, 1.4) * maxH) });
    }
    const pos = s.spectrumPos;
    const base = pos === "bottom" ? H - bottomPad : pos === "top" ? 70 : H / 2;
    const topY = (bh) => (pos === "bottom" ? base - bh : pos === "top" ? base : base - bh / 2);

    if (s.spectrumShape === "line") {
      const g = ctx.createLinearGradient(left, 0, left + total, 0);
      for (let i = 0; i <= 10; i++) {
        const u = i / 10;
        g.addColorStop(u, colorAt(s.spectrumMirror ? Math.abs(u - 0.5) * 2 : u, 0.95));
      }
      const curve = (yOf) => {
        ctx.beginPath();
        ctx.moveTo(items[0].x, yOf(items[0]));
        for (let k = 1; k < items.length; k++) {
          const a = items[k - 1], b = items[k];
          const mx = (a.x + b.x) / 2, my = (yOf(a) + yOf(b)) / 2;
          ctx.quadraticCurveTo(a.x, yOf(a), mx, my);
        }
        const last = items[items.length - 1];
        ctx.lineTo(last.x + bw, yOf(last));
      };
      const sides = pos === "middle" ? [(it) => base - it.bh / 2, (it) => base + it.bh / 2] : [(it) => (pos === "bottom" ? base - it.bh : base + it.bh)];
      ctx.lineWidth = 3;
      ctx.strokeStyle = g;
      ctx.fillStyle = g;
      ctx.shadowColor = colorAt(0, 0.8);
      ctx.shadowBlur = 10 * s.ringGlow;
      for (const yOf of sides) {
        curve(yOf);
        ctx.stroke();
        ctx.lineTo(items[items.length - 1].x + bw, base);
        ctx.lineTo(items[0].x, base);
        ctx.closePath();
        ctx.globalAlpha = 0.22;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.shadowBlur = 0;
      return;
    }

    for (const it of items) {
      ctx.fillStyle = colorAt(it.x01, 0.85);
      const y = topY(it.bh);
      if (s.spectrumShape === "dots") {
        const cell = bw + Math.max(1, gap);
        const r = bw / 2;
        if (pos === "middle") {
          const nn = Math.max(1, Math.floor(it.bh / 2 / cell));
          ctx.beginPath();
          for (let j = 0; j < nn; j++) {
            for (const sg of j ? [-1, 1] : [1]) {
              const yy = base + sg * j * cell;
              ctx.moveTo(it.x + bw, yy);
              ctx.arc(it.x + r, yy, r, 0, Math.PI * 2);
            }
          }
          ctx.fill();
        } else {
          const nn = Math.max(1, Math.floor(it.bh / cell));
          ctx.beginPath();
          for (let j = 0; j < nn; j++) {
            const yy = pos === "bottom" ? base - r - j * cell : base + r + j * cell;
            ctx.moveTo(it.x + bw, yy);
            ctx.arc(it.x + r, yy, r, 0, Math.PI * 2);
          }
          ctx.fill();
        }
      } else if (s.spectrumShape === "rounded" && ctx.roundRect) {
        ctx.beginPath();
        ctx.roundRect(it.x, y, bw, it.bh, Math.min(bw / 2, it.bh / 2));
        ctx.fill();
      } else {
        ctx.fillRect(it.x, y, bw, it.bh);
      }
      if (s.spectrumReflect && pos === "bottom" && s.spectrumShape !== "dots") {
        ctx.globalAlpha = 0.18;
        ctx.fillRect(it.x, base + 4, bw, it.bh * 0.35);
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawOrb(ctx, W, H, s, sm, t, colorAt) {
    const cx = W / 2, cy = H / 2;
    const R0 = (s.centerSize / 2) * (0.7 + sm.level * 0.25 + sm.beat * 0.15 * s.sensitivity * s.centerPulse);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R0 * 1.9);
    g.addColorStop(0, "rgba(255,255,255,0.95)");
    g.addColorStop(0.22, colorAt(0, 0.95));
    g.addColorStop(0.55, colorAt(0.5, 0.35));
    g.addColorStop(1, colorAt(1, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, R0 * 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    const pts = 120;
    for (let k = 0; k <= pts; k++) {
      const a = (k / pts) * Math.PI * 2;
      const v = bandAt(sm.bands, a / (Math.PI * 2) + t * 0.05);
      const rr = R0 * (0.85 + (v - 0.3) * 0.3 * s.sensitivity);
      const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
      if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = colorAt(0.2, 0.18);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = colorAt(0.3, 0.8);
    ctx.stroke();
  }

  function drawCenterGlow(ctx, W, H, s, sm, colorAt) {
    const cx = W / 2, cy = H / 2, r = s.centerSize * (0.75 + sm.beat * 0.25 * s.centerPulse);
    const g = ctx.createRadialGradient(cx, cy, s.centerSize * 0.3, cx, cy, r);
    g.addColorStop(0, colorAt(0, 0.55 + sm.beat * 0.3));
    g.addColorStop(1, colorAt(0, 0));
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  // ---------- background effects ----------
  function drawAurora(ctx, W, H, I, sm, t, colorAt) {
    const big = Math.max(W, H);
    for (let i = 0; i < 5; i++) {
      const cx = W * (0.5 + 0.42 * Math.sin(t * 0.07 * (i + 1) + i * 1.7));
      const cy = H * (0.5 + 0.38 * Math.cos(t * 0.05 * (i + 2) + i));
      const r = big * (0.32 + 0.08 * Math.sin(t * 0.3 + i)) * (1 + sm.level * 0.35 + sm.beat * 0.2);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, colorAt(i / 4, 0.5 * I * (0.6 + sm.level * 0.6)));
      g.addColorStop(1, colorAt(i / 4, 0));
      ctx.fillStyle = g;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
  }

  function drawWarp(ctx, W, H, I, sm, dt, stars, colorAt) {
    const cx = W / 2, cy = H / 2, f = Math.min(W, H) * 0.6;
    const speed = dt * (0.2 + sm.level * 1.1 + sm.beat * 2.5) * I;
    ctx.lineCap = "round";
    for (const st of stars) {
      const pz = st.z;
      st.z -= speed;
      const sx = cx + (st.x / st.z) * f, sy = cy + (st.y / st.z) * f;
      if (st.z < 0.03 || sx < -50 || sx > W + 50 || sy < -50 || sy > H + 50) {
        st.x = (Math.random() - 0.5) * 2; st.y = (Math.random() - 0.5) * 2; st.z = 1;
        continue;
      }
      const px = cx + (st.x / pz) * f, py = cy + (st.y / pz) * f;
      ctx.lineWidth = (1 - st.z) * 3 + 0.3;
      ctx.strokeStyle = colorAt(st.c, clamp((1 - st.z) * 1.1, 0, 1) * Math.min(I, 1.3));
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(sx, sy);
      ctx.stroke();
    }
  }

  function drawRipples(ctx, W, H, I, sm, dt, ripples, colorAt) {
    const cx = W / 2, cy = H / 2;
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.r += dt * (240 + sm.level * 320);
      rp.a -= dt * 0.55;
      if (rp.a <= 0) { ripples.splice(i, 1); continue; }
      ctx.lineWidth = 2 + rp.a * 5;
      ctx.strokeStyle = colorAt(rp.c, rp.a * 0.7 * I);
      ctx.beginPath();
      ctx.arc(cx, cy, rp.r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // concert-style light beams sweeping up from the bottom
  function drawBeams(ctx, W, H, I, sm, t, colorAt) {
    const n = 5, len = H * 1.5;
    for (let i = 0; i < n; i++) {
      const ox = W * (0.08 + (0.84 * i) / (n - 1)), oy = H + 20;
      const ang = -Math.PI / 2 + Math.sin(t * 0.5 + i * 1.3) * 0.6;
      const spread = 0.08 + sm.beat * 0.05;
      const a = (0.16 + sm.level * 0.22 + sm.beat * 0.4) * I;
      const g = ctx.createLinearGradient(ox, oy, ox + Math.cos(ang) * len, oy + Math.sin(ang) * len);
      g.addColorStop(0, colorAt(i / (n - 1), a));
      g.addColorStop(1, colorAt(i / (n - 1), 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + Math.cos(ang - spread) * len, oy + Math.sin(ang - spread) * len);
      ctx.lineTo(ox + Math.cos(ang + spread) * len, oy + Math.sin(ang + spread) * len);
      ctx.closePath();
      ctx.fill();
    }
  }

  // retro synthwave floor grid rushing toward you
  function drawGrid(ctx, W, H, I, sm, phase, colorAt) {
    const hz = H * 0.62, cx = W / 2;
    const glow = ctx.createLinearGradient(0, hz - 90, 0, hz);
    glow.addColorStop(0, colorAt(0, 0));
    glow.addColorStop(1, colorAt(0, 0.4 * I * (0.6 + sm.beat)));
    ctx.fillStyle = glow;
    ctx.fillRect(0, hz - 90, W, 90);
    ctx.lineWidth = 1.5 + sm.beat * 2;
    const off = phase % 1;
    for (let k = 0; k < 20; k++) {
      const d = k + 1 - off;
      if (d < 0.25) continue;
      const y = hz + ((H - hz) * 0.9) / d;
      if (y > H + 5) continue;
      ctx.strokeStyle = colorAt(0.3, clamp(1.4 / d, 0, 1) * 0.8 * I);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    ctx.strokeStyle = colorAt(0.6, 0.55 * I);
    ctx.beginPath();
    for (let i = -18; i <= 18; i++) {
      ctx.moveTo(cx + i * W * 0.006, hz);
      ctx.lineTo(cx + i * W * 0.16, H);
    }
    ctx.stroke();
    ctx.strokeStyle = colorAt(0, 0.9 * I);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, hz); ctx.lineTo(W, hz); ctx.stroke();
  }

  // hexagons zooming out of the center
  function drawTunnel(ctx, W, H, I, sm, t, phase, colorAt) {
    const N = 14, big = Math.max(W, H) * 0.9, cx = W / 2, cy = H / 2;
    for (let k = 0; k < N; k++) {
      const z = (k / N + phase) % 1;
      const r = z * z * big + 20;
      const a = Math.sin(z * Math.PI) * 0.6 * I * (0.6 + sm.level * 0.6 + sm.beat * 0.5);
      const rot = t * 0.15 + z * 1.2;
      ctx.lineWidth = 1 + z * 5;
      ctx.strokeStyle = colorAt(k / (N - 1), a);
      ctx.beginPath();
      for (let j = 0; j <= 6; j++) {
        const ang = rot + (j / 6) * Math.PI * 2;
        const px = cx + Math.cos(ang) * r, py = cy + Math.sin(ang) * r;
        if (j) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      }
      ctx.stroke();
    }
  }

  // ---------- particles ----------
  const NOTES = ["♪", "♫", "♬", "♩"];
  function spawn(kind, W, H, init) {
    const r = Math.random;
    const p = { x: r() * W, y: r() * H, vx: (r() - 0.5) * 0.25, vy: 0, s: 0.8 + r() * 2.2, a: r() * 6.28, c: r(), rot: r() * 6.28, vr: (r() - 0.5) * 0.04, life: r() };
    switch (kind) {
      case "snow": p.vy = 0.35 + r() * 0.6; if (!init) p.y = -8; break;
      case "rain": p.vy = 7 + r() * 5; p.vx = -0.8; p.s = 0.6 + r() * 0.8; if (!init) p.y = -20; break;
      case "petals": p.vy = 0.5 + r() * 0.6; p.vx = 0.3 + r() * 0.4; p.s = 3 + r() * 3; if (!init) { p.y = -10; p.x = r() * W * 1.2 - W * 0.2; } break;
      case "dust": p.vy = -(0.08 + r() * 0.25); if (!init) p.y = H + 8; break;
      case "embers": p.vy = -(0.4 + r() * 0.9); if (!init) p.y = H + 8; break;
      case "bubbles": p.vy = -(0.3 + r() * 0.6); p.s = 3 + r() * 7; if (!init) p.y = H + 12; break;
      case "notes": p.vy = -(0.3 + r() * 0.4); p.s = 12 + r() * 12; p.ch = NOTES[Math.floor(r() * NOTES.length)]; if (!init) p.y = H + 20; break;
      case "confetti": p.vy = 0.8 + r() * 1.2; p.vx = (r() - 0.5) * 0.8; p.s = 4 + r() * 4; p.vr = (r() - 0.5) * 0.2; if (!init) p.y = -10; break;
      case "stars": p.vx = 0; p.s = 0.5 + r() * 1.5; break;
      case "fireflies": p.vx = (r() - 0.5) * 0.6; p.vy = (r() - 0.5) * 0.6; p.s = 1.5 + r() * 2; break;
      case "sparkles": p.vx = 0; p.vy = 0; p.s = 2 + r() * 3; if (!init) p.life = 1; break;
    }
    return p;
  }

  function drawParticles(ctx, W, H, s, sm, t, dt, parts, colorAt) {
    const kind = s.particles;
    const speed = (1 + sm.level * 1.5 + sm.beat * 2.5) * s.particleSpeed;
    const sz = s.particleSize;
    for (let i = 0; i < parts.length; i++) {
      let p = parts[i];
      if (kind === "fireflies") {
        p.vx = clamp(p.vx + (Math.random() - 0.5) * 0.06, -0.7, 0.7);
        p.vy = clamp(p.vy + (Math.random() - 0.5) * 0.06, -0.7, 0.7);
      }
      const sway = kind === "snow" || kind === "petals" ? Math.sin(t + p.a) * 0.4 : kind === "bubbles" || kind === "notes" ? Math.sin(t * 1.5 + p.a) * 0.3 : 0;
      p.x += (p.vx + sway) * speed;
      p.y += p.vy * (kind === "rain" ? Math.max(0.6, speed * 0.6) : speed);
      p.rot += p.vr * speed;
      if (kind === "sparkles") {
        p.life -= dt * 0.6 * s.particleSpeed;
        if (p.life <= 0) p = parts[i] = spawn(kind, W, H, false);
      }
      if (p.x < -30 || p.x > W + 30 || p.y < -30 || p.y > H + 30) p = parts[i] = spawn(kind, W, H, false);
      const S = p.s * sz;

      switch (kind) {
        case "stars":
          ctx.fillStyle = `rgba(255,255,255,${(0.25 + 0.75 * Math.abs(Math.sin(t * 1.5 + p.a))).toFixed(3)})`;
          ctx.beginPath(); ctx.arc(p.x, p.y, S * (1 + sm.beat * 0.4), 0, 6.283); ctx.fill();
          break;
        case "snow":
          ctx.fillStyle = "rgba(255,255,255,0.75)";
          ctx.beginPath(); ctx.arc(p.x, p.y, S, 0, 6.283); ctx.fill();
          break;
        case "rain":
          ctx.strokeStyle = "rgba(190,210,255,0.45)";
          ctx.lineWidth = S;
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + p.vx * 2, p.y - 12 * sz); ctx.stroke();
          break;
        case "embers":
          ctx.fillStyle = `hsla(${(20 + p.c * 25).toFixed(1)},95%,${(55 + sm.beat * 15).toFixed(1)}%,${(0.5 + sm.beat * 0.4).toFixed(3)})`;
          ctx.beginPath(); ctx.arc(p.x, p.y, S * (1 + sm.beat * 0.4), 0, 6.283); ctx.fill();
          break;
        case "fireflies": {
          const col = colorAt(p.c, 0.3 + 0.7 * Math.abs(Math.sin(t * 2 + p.a)) * (0.5 + sm.beat));
          ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 10;
          ctx.beginPath(); ctx.arc(p.x, p.y, S, 0, 6.283); ctx.fill();
          ctx.shadowBlur = 0;
          break;
        }
        case "petals":
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.fillStyle = `hsla(${(340 + p.c * 15).toFixed(1)},80%,${(80 + p.c * 8).toFixed(1)}%,0.85)`;
          ctx.beginPath(); ctx.ellipse(0, 0, S, S * 0.55 * Math.abs(Math.cos(t + p.a)) + 0.5, 0, 0, 6.283); ctx.fill();
          ctx.restore();
          break;
        case "bubbles":
          ctx.strokeStyle = colorAt(p.c, 0.5 + sm.beat * 0.3);
          ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.arc(p.x, p.y, S * (1 + sm.beat * 0.15), 0, 6.283); ctx.stroke();
          ctx.fillStyle = "rgba(255,255,255,0.35)";
          ctx.beginPath(); ctx.arc(p.x - S * 0.35, p.y - S * 0.35, S * 0.18, 0, 6.283); ctx.fill();
          break;
        case "notes":
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.sin(t + p.a) * 0.3);
          ctx.fillStyle = colorAt(p.c, 0.55 + sm.beat * 0.4);
          ctx.font = `${Math.round(S * (1 + sm.beat * 0.2))}px sans-serif`;
          ctx.fillText(p.ch, 0, 0);
          ctx.restore();
          break;
        case "confetti":
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, Math.cos(p.rot * 2));
          ctx.fillStyle = colorAt(p.c, 0.9);
          ctx.fillRect(-S / 2, -S / 4, S, S / 2);
          ctx.restore();
          break;
        case "sparkles": {
          const a = Math.sin(p.life * Math.PI) * (0.6 + sm.beat * 0.6);
          const L = S * (1.5 + sm.beat);
          ctx.fillStyle = colorAt(p.c, a);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - L); ctx.quadraticCurveTo(p.x, p.y, p.x + L, p.y);
          ctx.quadraticCurveTo(p.x, p.y, p.x, p.y + L); ctx.quadraticCurveTo(p.x, p.y, p.x - L, p.y);
          ctx.quadraticCurveTo(p.x, p.y, p.x, p.y - L);
          ctx.fill();
          break;
        }
        default: // dust
          ctx.fillStyle = colorAt(p.c, 0.35 + sm.level * 0.4);
          ctx.beginPath(); ctx.arc(p.x, p.y, S * (1 + sm.beat * 0.4), 0, 6.283); ctx.fill();
      }
    }
  }

  function drawBursts(ctx, sz, dt, bursts, colorAt) {
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.x += b.vx * dt * 60; b.y += b.vy * dt * 60;
      b.vx *= 0.97; b.vy *= 0.97;
      b.life -= dt * 0.9;
      if (b.life <= 0) { bursts.splice(i, 1); continue; }
      ctx.fillStyle = colorAt(b.c, b.life);
      ctx.beginPath(); ctx.arc(b.x, b.y, (2.5 * b.life + 0.5) * sz, 0, 6.283); ctx.fill();
    }
  }

  function resizeImage(file, max) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => {
        const img = new Image();
        img.onload = () => {
          const sc = Math.min(1, max / Math.max(img.width, img.height));
          const c = document.createElement("canvas");
          c.width = Math.round(img.width * sc);
          c.height = Math.round(img.height * sc);
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          resolve(file.type === "image/png" ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.85));
        };
        img.onerror = reject;
        img.src = fr.result;
      };
      fr.onerror = reject;
      fr.readAsDataURL(file);
    });
  }

  let grainUrl = null;
  function getGrain() {
    if (grainUrl) return grainUrl;
    const c = document.createElement("canvas");
    c.width = c.height = 160;
    const x = c.getContext("2d");
    const im = x.createImageData(160, 160);
    for (let i = 0; i < im.data.length; i += 4) {
      const v = Math.random() * 255;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = v;
      im.data[i + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    grainUrl = c.toDataURL();
    return grainUrl;
  }

  // ---------- fullscreen fallback ----------
  // Real fullscreen ignores Spotify's layout. If it's refused, temporarily lift the
  // styles on parent elements that would trap a position:fixed child.
  let unlocked = [];
  function unlockAncestors(el) {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      unlocked.push([p, p.getAttribute("style")]);
      Object.assign(p.style, { transform: "none", filter: "none", contain: "none", willChange: "auto", backdropFilter: "none", perspective: "none" });
    }
  }
  function restoreAncestors() {
    for (const [p, st] of unlocked) { if (st === null) p.removeAttribute("style"); else p.setAttribute("style", st); }
    unlocked = [];
  }

  // ---------- styles ----------
  const CSS = `
.ag-root{position:relative;width:100%;height:100%;min-height:calc(100vh - 180px);overflow:hidden;background:#07070b;color:#fff;user-select:none;--ag-accent:#8b5cf6;--ag-c0:#8b5cf6;--ag-c1:#22d3ee;--ag-c2:#ec4899}
.ag-root.ag-full{position:fixed;inset:0;z-index:2147483000;min-height:0;width:100vw;height:100vh}
.ag-root:fullscreen{width:100vw;height:100vh}
.ag-bg{position:absolute;inset:-120px;background-size:cover;background-position:center}
.ag-grad{position:absolute;inset:0;background:linear-gradient(120deg,var(--ag-c0),var(--ag-c1),var(--ag-c2),var(--ag-c0));background-size:300% 300%;animation:ag-grad 24s ease infinite}
@keyframes ag-grad{0%{background-position:0% 50%}50%{background-position:100% 50%}100%{background-position:0% 50%}}
.ag-dim{position:absolute;inset:0;background:#000}
.ag-fxcanvas,.ag-canvas{position:absolute;inset:0;width:100%;height:100%}
.ag-fxcanvas{mix-blend-mode:screen}
.ag-vignette{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at center,transparent 45%,rgba(0,0,0,.7) 100%)}
.ag-grain{position:absolute;inset:-50%;pointer-events:none;opacity:.07;mix-blend-mode:overlay;animation:ag-grain .6s steps(5) infinite}
@keyframes ag-grain{0%{transform:translate(0,0)}20%{transform:translate(-3%,2%)}40%{transform:translate(2%,-4%)}60%{transform:translate(-4%,-1%)}80%{transform:translate(3%,3%)}100%{transform:translate(0,0)}}
.ag-stage{position:absolute;inset:0;will-change:transform}
.ag-center{position:absolute;left:50%;top:50%;will-change:transform;pointer-events:none}
.ag-art{object-fit:cover;box-shadow:0 10px 60px rgba(0,0,0,.6)}
.ag-art.round{border-radius:50%}
.ag-art.square{border-radius:14px}
.ag-custom{object-fit:contain;filter:drop-shadow(0 10px 30px rgba(0,0,0,.6))}
.ag-vinyl{border-radius:50%;box-shadow:0 10px 60px rgba(0,0,0,.7);background:conic-gradient(from 30deg,rgba(255,255,255,.10),transparent 15%,transparent 35%,rgba(255,255,255,.08) 50%,transparent 65%,transparent 85%,rgba(255,255,255,.10)),repeating-radial-gradient(circle,#0d0d0d 0 2px,#1b1b1b 2px 3px);display:grid;place-items:center}
.ag-vinyl img{width:38%;height:38%;border-radius:50%;object-fit:cover;border:3px solid #0d0d0d}
.ag-vinyl .ag-hole{position:absolute;width:4%;height:4%;border-radius:50%;background:#07070b}
.ag-titlecenter{text-align:center;width:min(70vw,900px);text-shadow:0 0 30px var(--ag-accent),0 4px 20px rgba(0,0,0,.8)}
.ag-titlecenter .t{font-weight:800;line-height:1.05;letter-spacing:-.02em}
.ag-titlecenter .a{opacity:.8;margin-top:10px}
.ag-ui{transition:opacity .4s}
.ag-idle{cursor:none}
.ag-idle .ag-ui{opacity:0;pointer-events:none}
.ag-top{position:absolute;top:16px;right:16px;display:flex;gap:8px;z-index:3}
.ag-btn{background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.15);color:#fff;border-radius:999px;padding:7px 14px;font-size:13px;cursor:pointer;backdrop-filter:blur(8px)}
.ag-btn:hover{background:rgba(255,255,255,.15)}
.ag-btn.sm{padding:4px 10px;font-size:12px}
.ag-badge{position:absolute;top:20px;left:24px;z-index:3;font-size:12px;opacity:.6}
.ag-info{position:absolute;left:24px;bottom:22px;z-index:3;text-shadow:0 2px 12px rgba(0,0,0,.6);max-width:40%}
.ag-title{font-size:20px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ag-artist{opacity:.75;font-size:14px}
.ag-transport{position:absolute;left:50%;bottom:20px;transform:translateX(-50%);display:flex;gap:10px;z-index:3}
.ag-tbtn{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.15);color:#fff;cursor:pointer;backdrop-filter:blur(8px)}
.ag-tbtn.main{width:48px;height:48px;background:#fff;color:#000}
.ag-panel{position:absolute;top:60px;right:16px;bottom:16px;width:300px;overflow-y:auto;background:rgba(14,14,20,.88);backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.1);border-radius:14px;padding:12px 16px;z-index:4;font-size:13px}
.ag-panel h3{margin:4px 0 2px;font-size:16px}
.ag-ver{opacity:.5;font-size:11px;margin-bottom:6px}
.ag-sech{display:flex;justify-content:space-between;align-items:center;width:100%;margin-top:6px;padding:9px 2px;background:none;border:none;border-top:1px solid rgba(255,255,255,.08);color:#fff;font-size:12px;letter-spacing:.08em;text-transform:uppercase;cursor:pointer;opacity:.85}
.ag-sech:hover{opacity:1}
.ag-secb{padding-bottom:6px}
.ag-sub{margin:12px 0 2px;font-size:11px;opacity:.5}
.ag-row{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:8px 0}
.ag-row select,.ag-row input[type=range]{width:140px}
.ag-row select,.ag-text{background:#222;color:#fff;border:1px solid #444;border-radius:6px;padding:3px 6px}
.ag-row input[type=color]{width:40px;height:24px;border:none;background:none;padding:0}
.ag-val{opacity:.5;font-size:11px;margin-left:4px}
.ag-wide{margin-top:10px;width:100%}
.ag-presetrow{display:flex;gap:6px;margin:8px 0}
.ag-text{flex:1;min-width:0}
.ag-file{display:none}
`;
  function injectStyles() {
    let el = document.getElementById("afterglow-styles");
    if (!el) {
      el = document.createElement("style");
      el.id = "afterglow-styles";
      document.head.appendChild(el);
    }
    el.textContent = CSS;
  }

  function icon(name, fallback) {
    const path = Spicetify.SVGIcons && Spicetify.SVGIcons[name];
    if (!path) return fallback;
    return h("svg", { viewBox: "0 0 16 16", width: 16, height: 16, fill: "currentColor", dangerouslySetInnerHTML: { __html: path } });
  }
  const notify = (msg) => { try { Spicetify.showNotification(msg); } catch (e) {} };

  // ---------- the app ----------
  function App() {
    const [st, setSt] = useState(loadSettings);
    const stRef = useRef(st);
    stRef.current = st;
    const [panel, setPanel] = useState(false);
    const [openSec, setOpenSec] = useState("Waves");
    const [full, setFull] = useState(false);
    const [idle, setIdle] = useState(false);
    const [track, setTrack] = useState(trackInfo);
    const [playing, setPlaying] = useState(Spicetify.Player.isPlaying());
    const [ambient, setAmbient] = useState(false);
    const [customImg, setCustomImg] = useState(() => lsGet(IMG_KEY) || "");
    const [bgImg, setBgImg] = useState(() => lsGet(BG_IMG_KEY) || "");
    const [userPresets, setUserPresets] = useState(loadPresets);
    const [presetName, setPresetName] = useState("");
    const [presetSel, setPresetSel] = useState("");

    const rootRef = useRef(null);
    const stageRef = useRef(null);
    const fxRef = useRef(null);
    const canvasRef = useRef(null);
    const centerRef = useRef(null);
    const dimRef = useRef(null);
    const fileRef = useRef(null);
    const pickTarget = useRef("center");
    const fullRef = useRef(false);
    const fallbackRef = useRef(false);

    const update = (k, v) =>
      setSt((prev) => {
        const next = { ...prev, [k]: v };
        saveSettings(next);
        return next;
      });
    const applySettings = (obj) => {
      const next = { ...DEFAULTS, ...obj };
      saveSettings(next);
      setSt(next);
    };

    const pickImage = (target) => {
      pickTarget.current = target;
      if (fileRef.current) fileRef.current.click();
    };
    const onPickImage = async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!file) return;
      const target = pickTarget.current;
      try {
        const url = await resizeImage(file, target === "bg" ? 1600 : 600);
        if (target === "bg") { setBgImg(url); if (!lsSet(BG_IMG_KEY, url)) notify("Image too large to remember after restart"); }
        else { setCustomImg(url); if (!lsSet(IMG_KEY, url)) notify("Image too large to remember after restart"); }
      } catch (err) {
        notify("Couldn't load that image");
      }
    };

    // ----- presets -----
    const savePreset = () => {
      const name = presetName.trim();
      if (!name) return notify("Type a name for the preset first");
      const next = { ...userPresets, [name]: st };
      setUserPresets(next);
      lsSet(PRESET_KEY, JSON.stringify(next));
      setPresetSel("u:" + name);
      setPresetName("");
      notify(`Saved preset "${name}"`);
    };
    const loadPreset = (v) => {
      setPresetSel(v);
      if (v.startsWith("b:")) applySettings(BUILTIN_PRESETS[v.slice(2)] || {});
      else if (v.startsWith("u:")) applySettings(userPresets[v.slice(2)] || {});
    };
    const deletePreset = () => {
      if (!presetSel.startsWith("u:")) return;
      const next = { ...userPresets };
      delete next[presetSel.slice(2)];
      setUserPresets(next);
      lsSet(PRESET_KEY, JSON.stringify(next));
      setPresetSel("");
    };

    // ----- fullscreen -----
    // Stay inside Spotify's page (so clicks keep working) and use real fullscreen,
    // which ignores Spotify's layout. Fall back to filling the window if it's refused.
    const enterFull = () => {
      const root = rootRef.current;
      if (!root || fullRef.current) return;
      fullRef.current = true;
      setFull(true);
      const fallback = () => {
        if (!fullRef.current || fallbackRef.current) return;
        fallbackRef.current = true;
        unlockAncestors(root);
      };
      try {
        const p = root.requestFullscreen ? root.requestFullscreen() : null;
        if (p && p.catch) p.catch(fallback); else if (!p) fallback();
      } catch (e) { fallback(); }
    };
    const exitFull = () => {
      if (!fullRef.current) return;
      fullRef.current = false;
      if (document.fullscreenElement) {
        try { const p = document.exitFullscreen(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
      }
      if (fallbackRef.current) { restoreAncestors(); fallbackRef.current = false; }
      setFull(false);
    };

    useEffect(() => {
      const onKey = (e) => {
        if (e.key === "Escape" && fullRef.current && !document.fullscreenElement) exitFull();
      };
      const onFsChange = () => {
        if (!document.fullscreenElement && fullRef.current && !fallbackRef.current) exitFull();
      };
      window.addEventListener("keydown", onKey);
      document.addEventListener("fullscreenchange", onFsChange);
      return () => {
        window.removeEventListener("keydown", onKey);
        document.removeEventListener("fullscreenchange", onFsChange);
        if (fullRef.current) {
          if (document.fullscreenElement) { try { document.exitFullscreen(); } catch (e) {} }
          if (fallbackRef.current) restoreAncestors();
          fullRef.current = false;
          fallbackRef.current = false;
        }
      };
    }, []);

    // ----- player events -----
    useEffect(() => {
      injectStyles();
      const onSong = () => {
        setTrack(trackInfo());
        setAmbient(false);
        engine.onSong().then(() => setAmbient(!engine.data));
      };
      const onPlayPause = () => { engine.sync(); setPlaying(Spicetify.Player.isPlaying()); };
      onSong();
      Spicetify.Player.addEventListener("songchange", onSong);
      Spicetify.Player.addEventListener("onplaypause", onPlayPause);
      return () => {
        Spicetify.Player.removeEventListener("songchange", onSong);
        Spicetify.Player.removeEventListener("onplaypause", onPlayPause);
      };
    }, []);

    // ----- render loop -----
    useEffect(() => {
      const canvas = canvasRef.current, fx = fxRef.current;
      const ctx = canvas.getContext("2d"), fctx = fx.getContext("2d");
      const FX_SCALE = 0.5;
      let W = 0, H = 0, dpr = 1, raf = 0, frameNo = 0;
      let parts = [], partKey = "";
      let angle = 0, last = performance.now(), lastBeatIdx = -1;
      let gridPhase = 0, tunnelPhase = 0;
      const stars = Array.from({ length: 260 }, () => ({ x: (Math.random() - 0.5) * 2, y: (Math.random() - 0.5) * 2, z: Math.random() * 0.97 + 0.03, c: Math.random() }));
      const ripples = [], bursts = [];
      const sm = { level: 0, beat: 0, bands: new Array(12).fill(0.3) };

      const resize = () => {
        const r = rootRef.current.getBoundingClientRect();
        dpr = window.devicePixelRatio || 1;
        W = r.width; H = r.height;
        canvas.width = Math.max(1, Math.round(W * dpr));
        canvas.height = Math.max(1, Math.round(H * dpr));
        fx.width = Math.max(1, Math.round(W * FX_SCALE));
        fx.height = Math.max(1, Math.round(H * FX_SCALE));
      };
      const ro = new ResizeObserver(resize);
      ro.observe(rootRef.current);
      resize();

      const frame = () => {
        raf = requestAnimationFrame(frame);
        frameNo++;
        const s = stRef.current;
        const now = performance.now();
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;

        const t = engine.time();
        const smp = engine.sample(t);
        const k = clamp(s.smoothing, 0.03, 0.8);
        sm.level = lerp(sm.level, smp.level, k);
        sm.beat = Math.max(smp.beat, sm.beat * (0.95 - k * 0.15));
        for (let i = 0; i < 12; i++) sm.bands[i] = lerp(sm.bands[i], smp.bands[i] || 0, k * 0.8);
        const onset = smp.beatIdx >= 0 && smp.beatIdx !== lastBeatIdx;
        lastBeatIdx = smp.beatIdx;

        const colorAt = makeColorAt(s, t);
        if (frameNo % 15 === 0) {
          const rs = rootRef.current.style;
          rs.setProperty("--ag-accent", colorAt(0, 1));
          rs.setProperty("--ag-c0", colorAt(0, 1));
          rs.setProperty("--ag-c1", colorAt(0.5, 1));
          rs.setProperty("--ag-c2", colorAt(1, 1));
        }

        // ----- background effects -----
        const I = s.bgFxIntensity;
        gridPhase += dt * (0.5 + sm.level * 1.5 + sm.beat * 2);
        tunnelPhase = (tunnelPhase + dt * (0.05 + sm.level * 0.2 + sm.beat * 0.35)) % 1;
        fctx.setTransform(FX_SCALE, 0, 0, FX_SCALE, 0, 0);
        fctx.clearRect(0, 0, W, H);
        fctx.globalCompositeOperation = "lighter";
        if (s.fxAurora) drawAurora(fctx, W, H, I, sm, t, colorAt);
        if (s.fxTunnel) drawTunnel(fctx, W, H, I, sm, t, tunnelPhase, colorAt);
        if (s.fxGrid) drawGrid(fctx, W, H, I, sm, gridPhase, colorAt);
        if (s.fxBeams) drawBeams(fctx, W, H, I, sm, t, colorAt);
        if (s.fxWarp) drawWarp(fctx, W, H, I, sm, dt, stars, colorAt);
        if (s.fxRipples) {
          if (onset && ripples.length < 30) ripples.push({ r: s.centerSize / 2 + 10, a: clamp(0.5 + smp.beat, 0.5, 1), c: Math.random() });
          drawRipples(fctx, W, H, I, sm, dt, ripples, colorAt);
        } else if (ripples.length) ripples.length = 0;
        fctx.globalCompositeOperation = "source-over";

        // ----- foreground -----
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);

        const pk = s.particles + ":" + s.particleCount + ":" + Math.round(W) + "x" + Math.round(H);
        if (pk !== partKey) {
          partKey = pk;
          parts = s.particles === "none" ? [] : Array.from({ length: s.particleCount }, () => spawn(s.particles, W, H, true));
        }
        const additive = !["petals", "confetti", "notes", "bubbles", "snow", "rain"].includes(s.particles);
        ctx.globalCompositeOperation = additive ? "lighter" : "source-over";
        if (parts.length) drawParticles(ctx, W, H, s, sm, t, dt, parts, colorAt);
        ctx.globalCompositeOperation = "lighter";
        if (s.particleBurst && onset && bursts.length < 400) {
          const n = Math.round(10 + smp.beat * 14);
          for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 5;
            const r0 = s.centerSize / 2;
            bursts.push({ x: W / 2 + Math.cos(a) * r0, y: H / 2 + Math.sin(a) * r0, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, c: Math.random() });
          }
        }
        if (bursts.length) drawBursts(ctx, s.particleSize, dt, bursts, colorAt);

        if (s.centerGlow && s.center !== "none" && s.center !== "orb" && s.center !== "title") drawCenterGlow(ctx, W, H, s, sm, colorAt);
        if (s.center === "orb") drawOrb(ctx, W, H, s, sm, t, colorAt);
        if (s.waveStyle === "rings" || s.waveStyle === "both") drawRings(ctx, W, H, s, sm, t, colorAt);
        if (s.waveStyle === "spectrum" || s.waveStyle === "both") {
          const pad = s.showControls || s.showInfo ? 90 : 40;
          drawSpectrum(ctx, W, H, s, sm, t, colorAt, pad);
        }

        if (s.beatFlash && sm.beat > 0.05) {
          const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.7);
          g.addColorStop(0, colorAt(0, sm.beat * 0.28 * I));
          g.addColorStop(1, colorAt(0.5, 0));
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, W, H);
        }
        ctx.globalCompositeOperation = "source-over";

        // ----- centerpiece transform -----
        const spinning = s.center === "vinyl" || (s.center === "album" && s.spinArt);
        if (spinning && Spicetify.Player.isPlaying()) angle = (angle + dt * (s.center === "vinyl" ? 90 + sm.level * 40 : 18 + sm.level * 30)) % 360;
        const el = centerRef.current;
        if (el) {
          const bob = s.center === "custom" || (s.center === "album" && !s.spinArt) ? Math.sin(t * 0.9) * 6 : 0;
          const sc = 1 + (sm.beat * (s.center === "title" ? 0.04 : 0.05) * s.sensitivity + sm.level * 0.03) * s.centerPulse;
          el.style.transform = `translate(-50%,calc(-50% + ${bob.toFixed(2)}px)) scale(${sc.toFixed(4)}) rotate(${spinning ? angle.toFixed(2) : 0}deg)`;
        }

        if (stageRef.current) {
          if (s.shake && sm.beat > 0.35) {
            const a = (sm.beat - 0.35) * 14 * s.sensitivity;
            stageRef.current.style.transform = `translate(${((Math.random() - 0.5) * a).toFixed(2)}px,${((Math.random() - 0.5) * a).toFixed(2)}px)`;
          } else if (stageRef.current.style.transform) stageRef.current.style.transform = "";
        }

        if (dimRef.current) dimRef.current.style.opacity = clamp(s.bgDim - sm.beat * 0.08, 0, 1).toFixed(3);
      };
      frame();
      return () => { cancelAnimationFrame(raf); ro.disconnect(); };
    }, []);

    // ----- hide UI when the mouse is idle -----
    useEffect(() => {
      let tm;
      const el = rootRef.current;
      const wake = () => {
        setIdle(false);
        clearTimeout(tm);
        tm = setTimeout(() => setIdle(true), stRef.current.uiHideDelay * 1000);
      };
      el.addEventListener("mousemove", wake);
      wake();
      return () => { el.removeEventListener("mousemove", wake); clearTimeout(tm); };
    }, []);

    // ----- centerpiece element -----
    const size = st.centerSize;
    let centerEl = null;
    if (st.center === "album" && track.art) {
      centerEl = h("img", { key: "album" + track.art, className: "ag-center ag-art " + (st.spinArt ? "round" : "square"), ref: centerRef, src: track.art, style: { width: size, height: size } });
    } else if (st.center === "vinyl") {
      centerEl = h("div", { key: "vinyl", className: "ag-center ag-vinyl", ref: centerRef, style: { width: size, height: size } },
        track.art && h("img", { src: track.art }), h("div", { className: "ag-hole" }));
    } else if (st.center === "title") {
      centerEl = h("div", { key: "title", className: "ag-center ag-titlecenter", ref: centerRef },
        h("div", { className: "t", style: { fontSize: Math.round(size * 0.24) } }, track.title),
        h("div", { className: "a", style: { fontSize: Math.round(size * 0.1) } }, track.artist));
    } else if (st.center === "custom" && customImg) {
      centerEl = h("img", { key: "custom", className: "ag-center ag-custom", ref: centerRef, src: customImg, style: { width: size * 1.3, height: size * 1.3 } });
    }

    // ----- background base -----
    let bgEl = null;
    const blur = { filter: `blur(${st.bgBlur}px) saturate(1.3)` };
    if (st.background === "album" && track.art) bgEl = h("div", { className: "ag-bg", style: { backgroundImage: `url("${track.art}")`, ...blur } });
    else if (st.background === "custom" && bgImg) bgEl = h("div", { className: "ag-bg", style: { backgroundImage: `url("${bgImg}")`, ...blur } });
    else if (st.background === "gradient") bgEl = h("div", { className: "ag-grad" });

    // ----- settings panel -----
    const fmt = (v) => (Math.abs(v) >= 10 ? Math.round(v) : Math.round(v * 100) / 100);
    const Row = (label, control) => h("label", { className: "ag-row" }, h("span", null, label), control);
    const sel = (label, key, opts) =>
      Row(label, h("select", { value: st[key], onChange: (e) => update(key, e.target.value) }, ...opts.map(([v, l]) => h("option", { key: v, value: v }, l))));
    const rng = (label, key, min, max, step) =>
      Row(h("span", null, label, h("span", { className: "ag-val" }, fmt(st[key]))),
        h("input", { type: "range", min, max, step, value: st[key], onChange: (e) => update(key, parseFloat(e.target.value)) }));
    const chk = (label, key) => Row(label, h("input", { type: "checkbox", checked: !!st[key], onChange: (e) => update(key, e.target.checked) }));
    const col = (label, key) => Row(label, h("input", { type: "color", value: st[key], onChange: (e) => update(key, e.target.value) }));
    const sub = (txt) => h("div", { className: "ag-sub" }, txt);
    const Section = (title, ...kids) =>
      h("div", { key: title },
        h("button", { className: "ag-sech", onClick: () => setOpenSec(openSec === title ? "" : title) }, title, h("span", null, openSec === title ? "–" : "+")),
        openSec === title && h("div", { className: "ag-secb" }, ...kids));

    const hasRings = st.waveStyle === "rings" || st.waveStyle === "both";
    const hasSpec = st.waveStyle === "spectrum" || st.waveStyle === "both";

    const panelEl = panel && h("div", { className: "ag-panel" },
      h("h3", null, "Customize"),
      h("div", { className: "ag-ver" }, "Afterglow v" + VERSION),

      Section("Presets",
        Row("Load", h("select", { value: presetSel, onChange: (e) => loadPreset(e.target.value) },
          h("option", { value: "" }, "Choose…"),
          ...Object.keys(BUILTIN_PRESETS).map((n) => h("option", { key: "b" + n, value: "b:" + n }, n)),
          ...Object.keys(userPresets).map((n) => h("option", { key: "u" + n, value: "u:" + n }, "★ " + n)))),
        h("div", { className: "ag-presetrow" },
          h("input", { className: "ag-text", placeholder: "Name your look", value: presetName, onChange: (e) => setPresetName(e.target.value), onKeyDown: (e) => { e.stopPropagation(); if (e.key === "Enter") savePreset(); } }),
          h("button", { className: "ag-btn sm", onClick: savePreset }, "Save")),
        presetSel.startsWith("u:") && h("button", { className: "ag-btn sm", onClick: deletePreset }, "Delete " + presetSel.slice(2))),

      Section("Waves",
        sel("Style", "waveStyle", [["rings", "Rings"], ["spectrum", "Spectrum"], ["both", "Both"], ["none", "None"]]),
        rng("Sensitivity", "sensitivity", 0.3, 2.5, 0.05),
        rng("Responsiveness", "smoothing", 0.05, 0.6, 0.01),
        hasRings && sub("Rings"),
        hasRings && sel("Ring style", "ringStyle", [["wave", "Wave"], ["spikes", "Spikes"], ["dotted", "Dotted"], ["dashed", "Dashed"]]),
        hasRings && rng("Rings", "ringCount", 1, 12, 1),
        hasRings && rng("Spacing", "ringSpacing", 8, 70, 1),
        hasRings && rng("Thickness", "thickness", 1, 10, 0.5),
        hasRings && rng("Rotation speed", "ringSpin", 0, 5, 0.1),
        rng("Glow", "ringGlow", 0, 2.5, 0.05)),

      hasSpec && Section("Spectrum",
        rng("Length", "spectrumWidth", 0.3, 1, 0.01),
        rng("Bars", "spectrumBars", 16, 160, 2),
        rng("Height", "spectrumHeight", 0.08, 0.6, 0.01),
        rng("Bar gap", "spectrumGap", 0, 12, 0.5),
        sel("Shape", "spectrumShape", [["bars", "Bars"], ["rounded", "Rounded bars"], ["dots", "Dots"], ["line", "Smooth line"]]),
        sel("Position", "spectrumPos", [["bottom", "Bottom"], ["middle", "Middle"], ["top", "Top"]]),
        chk("Mirror from center", "spectrumMirror"),
        st.spectrumPos === "bottom" && chk("Reflection", "spectrumReflect")),

      Section("Colors",
        sel("Mode", "colorMode", [["album", "Album cover"], ["rainbow", "Rainbow"], ["single", "Single color"], ["gradient", "Two-color gradient"]]),
        (st.colorMode === "single" || st.colorMode === "gradient") && col(st.colorMode === "gradient" ? "First color" : "Color", "singleColor"),
        st.colorMode === "gradient" && col("Second color", "secondColor"),
        rng("Saturation", "saturation", 0, 1.5, 0.05),
        rng("Color shift speed", "hueShift", 0, 60, 1)),

      Section("Centerpiece",
        sel("Show", "center", [["album", "Album art"], ["vinyl", "Vinyl record"], ["orb", "Glowing orb"], ["title", "Song title"], ["custom", "Your image"], ["none", "Nothing"]]),
        st.center !== "none" && rng("Size", "centerSize", 80, 460, 5),
        st.center !== "none" && rng("Beat pulse", "centerPulse", 0, 3, 0.05),
        st.center === "album" && chk("Spin like a record", "spinArt"),
        (st.center === "album" || st.center === "vinyl" || st.center === "custom") && chk("Glow behind", "centerGlow"),
        st.center === "custom" && h("button", { className: "ag-btn ag-wide", onClick: () => pickImage("center") }, customImg ? "Change image" : "Choose image")),

      Section("Background",
        sel("Base", "background", [["album", "Blurred album art"], ["gradient", "Moving gradient"], ["custom", "Your image"], ["solid", "Solid dark"]]),
        st.background === "custom" && h("button", { className: "ag-btn ag-wide", onClick: () => pickImage("bg") }, bgImg ? "Change background image" : "Choose background image"),
        (st.background === "album" || st.background === "custom") && rng("Blur", "bgBlur", 0, 100, 1),
        rng("Dim", "bgDim", 0, 0.95, 0.05),
        sub("Effects (mix as many as you like)"),
        chk("Aurora", "fxAurora"),
        chk("Warp speed", "fxWarp"),
        chk("Beat ripples", "fxRipples"),
        chk("Concert light beams", "fxBeams"),
        chk("Synthwave grid", "fxGrid"),
        chk("Hyperspace tunnel", "fxTunnel"),
        rng("Effect intensity", "bgFxIntensity", 0.2, 2, 0.05),
        sub("Extras"),
        chk("Flash on beats", "beatFlash"),
        chk("Shake on beats", "shake"),
        chk("Vignette", "vignette"),
        chk("Film grain", "grain")),

      Section("Particles",
        sel("Type", "particles", [
          ["none", "None"], ["dust", "Dust"], ["snow", "Snow"], ["rain", "Rain"], ["stars", "Twinkling stars"],
          ["sparkles", "Sparkles"], ["embers", "Embers"], ["fireflies", "Fireflies"], ["petals", "Petals"],
          ["bubbles", "Bubbles"], ["notes", "Music notes"], ["confetti", "Confetti"],
        ]),
        st.particles !== "none" && rng("Amount", "particleCount", 10, 300, 5),
        st.particles !== "none" && rng("Size", "particleSize", 0.3, 3, 0.05),
        st.particles !== "none" && rng("Speed", "particleSpeed", 0, 3, 0.05),
        chk("Burst on beats", "particleBurst")),

      Section("Interface",
        chk("Show song info", "showInfo"),
        chk("Show playback controls", "showControls"),
        rng("Hide controls after (s)", "uiHideDelay", 1, 10, 0.5)),

      h("button", { className: "ag-btn ag-wide", onClick: () => { applySettings({}); setPresetSel(""); } }, "Reset to defaults"),
      h("input", { type: "file", accept: "image/*", className: "ag-file", ref: fileRef, onChange: onPickImage })
    );

    const rootClass = "ag-root" + (full ? " ag-full" : "") + (idle && !panel ? " ag-idle" : "");

    return h("div", { className: rootClass, ref: rootRef },
      bgEl,
      h("div", { className: "ag-dim", ref: dimRef, style: { opacity: st.bgDim } }),
      h("canvas", { className: "ag-fxcanvas", ref: fxRef }),
      st.vignette && h("div", { className: "ag-vignette" }),
      h("div", { className: "ag-stage", ref: stageRef }, h("canvas", { className: "ag-canvas", ref: canvasRef }), centerEl),
      st.grain && h("div", { className: "ag-grain", style: { backgroundImage: `url(${getGrain()})` } }),

      ambient && h("div", { className: "ag-badge ag-ui" }, "Ambient mode — no audio analysis for this track"),

      h("div", { className: "ag-top ag-ui" },
        h("button", { className: "ag-btn", onClick: () => setPanel(!panel) }, panel ? "Close" : "Customize"),
        h("button", { className: "ag-btn", onClick: () => (full ? exitFull() : enterFull()) }, full ? "Exit fullscreen" : "Fullscreen")),

      st.showInfo && h("div", { className: "ag-info ag-ui" },
        h("div", { className: "ag-title" }, track.title),
        h("div", { className: "ag-artist" }, track.artist)),

      st.showControls && h("div", { className: "ag-transport ag-ui" },
        h("button", { className: "ag-tbtn", onClick: () => Spicetify.Player.back(), title: "Previous" }, icon("skip-back", "⏮")),
        h("button", { className: "ag-tbtn main", onClick: () => Spicetify.Player.togglePlay(), title: "Play/Pause" }, playing ? icon("pause", "⏸") : icon("play", "▶")),
        h("button", { className: "ag-tbtn", onClick: () => Spicetify.Player.next(), title: "Next" }, icon("skip-forward", "⏭"))),

      panelEl
    );
  }

  return App;
})();

function render() {
  return Spicetify.React.createElement(AfterglowApp);
}
