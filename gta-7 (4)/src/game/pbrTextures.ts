import * as THREE from 'three';

export class ProceduralPBR {
  private textures: THREE.Texture[] = [];
  private facadeCache = new Map<string, THREE.Texture>();
  private emissiveFacadeCache = new Map<string, THREE.Texture>();
  private envRT: THREE.WebGLRenderTarget | null = null;
  private maxAniso = 4;

  init(renderer: THREE.WebGLRenderer, scene: THREE.Scene): void {
    this.maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4);

    // Calibrated procedural environment map for realistic automotive reflections without glare
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color('#283c54');

    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(40, 24, 16),
      new THREE.MeshBasicMaterial({ color: '#6488b0', side: THREE.BackSide })
    );
    const groundHalf = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80),
      new THREE.MeshBasicMaterial({ color: '#1b2230', side: THREE.DoubleSide })
    );
    groundHalf.rotation.x = -Math.PI / 2;
    groundHalf.position.y = -4;

    const stripMat = new THREE.MeshBasicMaterial({ color: '#dbeafe' });
    const strip1 = new THREE.Mesh(new THREE.PlaneGeometry(36, 3), stripMat);
    strip1.position.set(0, 18, -14);
    strip1.rotation.x = Math.PI * 0.35;
    const strip2 = new THREE.Mesh(new THREE.PlaneGeometry(36, 2), stripMat);
    strip2.position.set(0, 16, 16);
    strip2.rotation.x = -Math.PI * 0.38;

    envScene.add(skyDome, groundHalf, strip1, strip2);
    this.envRT = pmrem.fromScene(envScene, 0.04);
    scene.environment = this.envRT.texture;
    pmrem.dispose();
  }

  private register<T extends THREE.Texture>(tex: T, srgb: boolean, repeatX = 1, repeatY = 1): T {
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = this.maxAniso;
    tex.needsUpdate = true;
    this.textures.push(tex);
    return tex;
  }

  private createFallbackTexture(colorHex: string, srgb: boolean, repeatX = 1, repeatY = 1): THREE.DataTexture {
    const col = new THREE.Color(colorHex);
    const data = new Uint8Array([
      Math.round(col.r * 255),
      Math.round(col.g * 255),
      Math.round(col.b * 255),
      255,
    ]);
    return this.register(new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat), srgb, repeatX, repeatY);
  }

  getAsphalt(): THREE.Texture {
    if (typeof document === 'undefined') return this.createFallbackTexture('#26303f', true, 16, 16);
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#26303f';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3200; i++) {
      const x = (i * 73) % 256;
      const y = (i * 139) % 256;
      const v = 32 + ((i * 17) % 26);
      ctx.fillStyle = `rgb(${v},${v + 5},${v + 11})`;
      ctx.fillRect(x, y, 2, 2);
    }
    return this.register(new THREE.CanvasTexture(c), true, 16, 16);
  }

  getConcrete(): THREE.Texture {
    if (typeof document === 'undefined') return this.createFallbackTexture('#94a3b8', true, 10, 10);
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(51,65,85,0.22)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= 256; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, x);
      ctx.lineTo(256, x);
      ctx.stroke();
    }
    return this.register(new THREE.CanvasTexture(c), true, 10, 10);
  }

  getGrass(): THREE.Texture {
    if (typeof document === 'undefined') return this.createFallbackTexture('#2d6a3e', true, 24, 24);
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#2d6a3e';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2400; i++) {
      const x = (i * 97) % 256;
      const y = (i * 53) % 256;
      ctx.fillStyle = i % 2 === 0 ? '#367d49' : '#245833';
      ctx.fillRect(x, y, 2, 3);
    }
    return this.register(new THREE.CanvasTexture(c), true, 24, 24);
  }

  getBuildingFacade(baseColor: string, litColor: string, key: string): THREE.Texture {
    const existing = this.facadeCache.get(key);
    if (existing) return existing;
    if (typeof document === 'undefined') {
      const tex = this.createFallbackTexture(baseColor, true, 2, 3);
      this.facadeCache.set(key, tex);
      return tex;
    }

    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 256, 256);

    const cols = 8;
    const rows = 12;
    const cw = 256 / cols;
    const rh = 256 / rows;
    for (let r = 0; r < rows; r++) {
      for (let cl = 0; cl < cols; cl++) {
        const hash = Math.abs((r * 31 + cl * 17 + key.length * 13) % 10);
        ctx.fillStyle = hash < 5 ? litColor : '#09111f';
        ctx.fillRect(cl * cw + 4, r * rh + 4, cw - 8, rh - 7);
      }
    }

    const tex = this.register(new THREE.CanvasTexture(c), true, 2, 3);
    this.facadeCache.set(key, tex);
    return tex;
  }

  getBuildingEmissiveFacade(litColor: string, key: string): THREE.Texture {
    const existing = this.emissiveFacadeCache.get(key);
    if (existing) return existing;
    if (typeof document === 'undefined') {
      const tex = this.createFallbackTexture('#000000', true, 2, 3);
      this.emissiveFacadeCache.set(key, tex);
      return tex;
    }

    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 256, 256);

    const cols = 8;
    const rows = 12;
    const cw = 256 / cols;
    const rh = 256 / rows;
    for (let r = 0; r < rows; r++) {
      for (let cl = 0; cl < cols; cl++) {
        const hash = Math.abs((r * 31 + cl * 17 + key.length * 13) % 10);
        if (hash < 5) {
          ctx.fillStyle = litColor;
          ctx.fillRect(cl * cw + 4, r * rh + 4, cw - 8, rh - 7);
        }
      }
    }

    const tex = this.register(new THREE.CanvasTexture(c), true, 2, 3);
    this.emissiveFacadeCache.set(key, tex);
    return tex;
  }

  getCarbonWeave(): THREE.Texture {
    if (typeof document === 'undefined') return this.createFallbackTexture('#111827', true, 6, 6);
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y += 8) {
      for (let x = 0; x < 64; x += 8) {
        ctx.fillStyle = (x + y) % 16 === 0 ? '#1f2937' : '#0b0f17';
        ctx.fillRect(x, y, 6, 4);
      }
    }
    return this.register(new THREE.CanvasTexture(c), true, 6, 6);
  }

  getBrakeRotor(): THREE.Texture {
    if (typeof document === 'undefined') return this.createFallbackTexture('#94a3b8', true, 1, 1);
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    for (let r = 20; r <= 58; r += 8) {
      ctx.beginPath();
      ctx.arc(64, 64, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#1e293b';
    for (let a = 0; a < 12; a++) {
      const ang = (a / 12) * Math.PI * 2;
      for (let r = 30; r <= 54; r += 10) {
        ctx.beginPath();
        ctx.arc(64 + Math.cos(ang + r * 0.02) * r, 64 + Math.sin(ang + r * 0.02) * r, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return this.register(new THREE.CanvasTexture(c), true, 1, 1);
  }

  getTireTread(): THREE.Texture {
    if (typeof document === 'undefined') return this.createFallbackTexture('#111827', true, 1, 6);
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#030712';
    ctx.lineWidth = 4;
    for (let y = 0; y < 128; y += 16) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(64, y + 6);
      ctx.lineTo(128, y);
      ctx.stroke();
    }
    return this.register(new THREE.CanvasTexture(c), true, 1, 6);
  }

  getTeakWood(): THREE.Texture {
    if (typeof document === 'undefined') return this.createFallbackTexture('#92542b', true, 2, 2);
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#92542b';
    ctx.fillRect(0, 0, 128, 128);
    for (let x = 0; x < 128; x += 16) {
      ctx.fillStyle = x % 32 === 0 ? '#a66335' : '#854922';
      ctx.fillRect(x, 0, 14, 128);
      ctx.fillStyle = '#1e1b18';
      ctx.fillRect(x + 14, 0, 2, 128);
    }
    return this.register(new THREE.CanvasTexture(c), true, 2, 2);
  }

  getBrushedMetal(): THREE.Texture {
    if (typeof document === 'undefined') return this.createFallbackTexture('#cbd5e1', true, 3, 3);
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#c8d0da';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y++) {
      const shade = 188 + Math.round(Math.sin(y * 1.7) * 14 + ((y * 37) % 19) - 9);
      ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 10})`;
      ctx.fillRect(0, y, 256, 1);
    }
    return this.register(new THREE.CanvasTexture(c), true, 2, 2);
  }

  getGaugeDialFace(
    maxVal: number,
    stepVal: number,
    redlineFrom?: number,
    theme?: {
      unitLabel?: string;
      accentColor?: string;
      ringColor?: string;
      bgInner?: string;
      bgOuter?: string;
      tickColor?: string;
      textColor?: string;
      redColor?: string;
    }
  ): THREE.Texture {
    if (typeof document === 'undefined') return this.createFallbackTexture('#090d16', true, 1, 1);
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const cx = 128;
    const cy = 128;

    const bgInner = theme?.bgInner ?? '#0f172a';
    const bgOuter = theme?.bgOuter ?? '#070b14';
    const ringColor = theme?.ringColor ?? '#334155';
    const tickColor = theme?.tickColor ?? '#e2e8f0';
    const textColor = theme?.textColor ?? '#f8fafc';
    const accentColor = theme?.accentColor ?? '#38bdf8';
    const redColor = theme?.redColor ?? '#ef4444';
    const unitLabel = theme?.unitLabel ?? (stepVal >= 20 ? 'MPH' : 'x1000 RPM');

    const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, 124);
    grad.addColorStop(0, bgInner);
    grad.addColorStop(0.84, bgOuter);
    grad.addColorStop(1, '#111827');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, 118, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 112, Math.PI * 0.75, Math.PI * 2.25);
    ctx.stroke();

    // Gauge sweeps clockwise from 135deg (bottom-left) to 405deg (bottom-right) = 270deg span
    const startA = Math.PI * 0.75;
    const sweepA = Math.PI * 1.5;

    if (redlineFrom !== undefined && redlineFrom < maxVal) {
      const rStart = startA + sweepA * (redlineFrom / maxVal);
      ctx.strokeStyle = redColor;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(cx, cy, 101, rStart, startA + sweepA);
      ctx.stroke();
    }

    const totalTicks = Math.round(maxVal / stepVal);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 17px sans-serif';
    for (let i = 0; i <= totalTicks; i++) {
      const val = i * stepVal;
      const t = val / maxVal;
      const a = startA + sweepA * t;
      const isRed = redlineFrom !== undefined && val >= redlineFrom;
      ctx.strokeStyle = isRed ? '#f87171' : tickColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 89, cy + Math.sin(a) * 89);
      ctx.lineTo(cx + Math.cos(a) * 107, cy + Math.sin(a) * 107);
      ctx.stroke();

      // Minor halfway sub-tick
      if (i < totalTicks) {
        const subA = startA + sweepA * ((val + stepVal * 0.5) / maxVal);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(subA) * 97, cy + Math.sin(subA) * 97);
        ctx.lineTo(cx + Math.cos(subA) * 106, cy + Math.sin(subA) * 106);
        ctx.stroke();
      }

      ctx.fillStyle = isRed ? '#fca5a5' : textColor;
      ctx.fillText(String(val), cx + Math.cos(a) * 68, cy + Math.sin(a) * 68);
    }

    ctx.fillStyle = accentColor;
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(unitLabel, cx, cy + 56);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAniso;
    tex.needsUpdate = true;
    this.textures.push(tex);
    return tex;
  }

  createDigitalEvDisplay(): {
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    texture: THREE.CanvasTexture;
  } | null {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = this.maxAniso;
    this.textures.push(texture);
    return { canvas, ctx, texture };
  }

  dispose(): void {
    this.textures.forEach((t) => t.dispose());
    this.textures = [];
    this.facadeCache.clear();
    this.emissiveFacadeCache.clear();
    if (this.envRT) {
      this.envRT.dispose();
      this.envRT = null;
    }
  }
}
