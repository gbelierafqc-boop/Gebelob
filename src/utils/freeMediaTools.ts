export type ProceduralStyle = 'mesh' | 'ondas' | 'grilla' | 'luz_focal' | 'geometrico';

export type FreeAudioMood = 'none' | 'corporate' | 'energetic' | 'minimal';

export interface FreeAudioMoodOption {
  id: FreeAudioMood;
  label: string;
  description: string;
}

export const FREE_AUDIO_MOODS: FreeAudioMoodOption[] = [
  { id: 'none', label: 'Sin audio', description: 'Video mudo listo para redes' },
  { id: 'corporate', label: 'Corporativo suave', description: 'Acorde cálido sintetizado gratis' },
  { id: 'energetic', label: 'Energético comercial', description: 'Pulso dinámico sutil' },
  { id: 'minimal', label: 'Minimal editorial', description: 'Atmósfera limpia y serena' },
];

export function sanitizeSvgForClient(raw: string): string {
  const start = raw.indexOf('<svg');
  const end = raw.lastIndexOf('</svg>');
  if (start === -1 || end === -1 || end <= start) return '';
  let svg = raw.slice(start, end + 6);
  svg = svg.replace(/<script[\s\S]*?<\/script>/gi, '');
  svg = svg.replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '');
  svg = svg.replace(/<iframe[\s\S]*?<\/iframe>/gi, '');
  svg = svg.replace(/<object[\s\S]*?<\/object>/gi, '');
  svg = svg.replace(/<embed[\s\S]*?>/gi, '');
  svg = svg.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  svg = svg.replace(/\s(xlink:)?href\s*=\s*("(?!(#))[^"]*"|'(?!(#))[^']*')/gi, '');
  svg = svg.replace(/javascript:/gi, '');
  svg = svg.replace(/url\s*\(\s*["']?https?:[^)]*\)/gi, 'none');
  if (!/\sxmlns=/.test(svg)) {
    svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return svg.trim();
}

export function svgToDataUrl(svg: string): string {
  const clean = sanitizeSvgForClient(svg);
  if (!clean) return '';
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(clean)}`;
}

function safeHex(value: string, fallback: string): string {
  return /^#[0-9a-fA-F]{3,8}$/.test(value.trim()) ? value.trim() : fallback;
}

export function generateProceduralGraphicSvg(params: {
  style: ProceduralStyle;
  width: number;
  height: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
}): string {
  const W = Math.max(200, Math.round(params.width));
  const H = Math.max(200, Math.round(params.height));
  const c1 = safeHex(params.primaryColor, '#2563eb');
  const c2 = safeHex(params.secondaryColor, '#0f172a');
  const c3 = safeHex(params.accentColor, '#38bdf8');

  if (params.style === 'mesh') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <radialGradient id="g1" cx="18%" cy="22%" r="65%"><stop offset="0%" stop-color="${c1}" stop-opacity="0.95"/><stop offset="100%" stop-color="${c2}" stop-opacity="0"/></radialGradient>
    <radialGradient id="g2" cx="84%" cy="76%" r="60%"><stop offset="0%" stop-color="${c3}" stop-opacity="0.78"/><stop offset="100%" stop-color="${c2}" stop-opacity="0"/></radialGradient>
    <radialGradient id="g3" cx="76%" cy="18%" r="48%"><stop offset="0%" stop-color="${c1}" stop-opacity="0.55"/><stop offset="100%" stop-color="${c2}" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="${c2}"/>
  <rect width="${W}" height="${H}" fill="url(#g1)"/>
  <rect width="${W}" height="${H}" fill="url(#g2)"/>
  <rect width="${W}" height="${H}" fill="url(#g3)"/>
</svg>`;
  }

  if (params.style === 'ondas') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c2}"/><stop offset="100%" stop-color="${c1}"/></linearGradient>
    <linearGradient id="w1" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="${c3}" stop-opacity="0.35"/><stop offset="100%" stop-color="${c1}" stop-opacity="0.15"/></linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <path d="M0 ${H * 0.62} Q ${W * 0.25} ${H * 0.45}, ${W * 0.5} ${H * 0.64} T ${W} ${H * 0.55} L ${W} ${H} L 0 ${H} Z" fill="url(#w1)"/>
  <path d="M0 ${H * 0.76} Q ${W * 0.3} ${H * 0.62}, ${W * 0.62} ${H * 0.8} T ${W} ${H * 0.72} L ${W} ${H} L 0 ${H} Z" fill="${c3}" fill-opacity="0.16"/>
  <path d="M0 ${H * 0.88} Q ${W * 0.35} ${H * 0.78}, ${W * 0.72} ${H * 0.9} T ${W} ${H * 0.84} L ${W} ${H} L 0 ${H} Z" fill="${c2}" fill-opacity="0.45"/>
</svg>`;
  }

  if (params.style === 'grilla') {
    const step = Math.max(48, Math.round(W / 14));
    const lines: string[] = [];
    for (let x = step; x < W; x += step) {
      lines.push(`<line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke="${c3}" stroke-opacity="0.14" stroke-width="1"/>`);
    }
    for (let y = step; y < H; y += step) {
      lines.push(`<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="${c3}" stroke-opacity="0.14" stroke-width="1"/>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <radialGradient id="glow" cx="50%" cy="35%" r="65%"><stop offset="0%" stop-color="${c1}" stop-opacity="0.42"/><stop offset="100%" stop-color="${c2}" stop-opacity="1"/></radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="${c2}"/>
  <rect width="${W}" height="${H}" fill="url(#glow)"/>
  ${lines.join('\n  ')}
  <circle cx="${W * 0.5}" cy="${H * 0.35}" r="${Math.min(W, H) * 0.28}" fill="none" stroke="${c3}" stroke-opacity="0.22" stroke-width="2"/>
</svg>`;
  }

  if (params.style === 'luz_focal') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <radialGradient id="spot" cx="50%" cy="50%" r="58%"><stop offset="0%" stop-color="${c3}" stop-opacity="0.55"/><stop offset="45%" stop-color="${c1}" stop-opacity="0.32"/><stop offset="100%" stop-color="${c2}" stop-opacity="1"/></radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="${c2}"/>
  <rect width="${W}" height="${H}" fill="url(#spot)"/>
  <ellipse cx="${W * 0.5}" cy="${H * 0.86}" rx="${W * 0.38}" ry="${H * 0.08}" fill="${c3}" fill-opacity="0.16"/>
</svg>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <linearGradient id="bgGeo" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c2}"/><stop offset="100%" stop-color="${c1}" stop-opacity="0.9"/></linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bgGeo)"/>
  <circle cx="${W * 0.82}" cy="${H * 0.2}" r="${Math.min(W, H) * 0.24}" fill="${c3}" fill-opacity="0.26"/>
  <circle cx="${W * 0.14}" cy="${H * 0.82}" r="${Math.min(W, H) * 0.28}" fill="${c1}" fill-opacity="0.38"/>
  <rect x="${W * 0.62}" y="${H * 0.54}" width="${W * 0.28}" height="${W * 0.28}" rx="32" transform="rotate(18 ${W * 0.76} ${H * 0.68})" fill="${c3}" fill-opacity="0.18" stroke="${c3}" stroke-opacity="0.35" stroke-width="2"/>
</svg>`;
}

export async function renderSvgDataUrlToPngBlob(
  svgDataUrl: string,
  width: number,
  height: number,
): Promise<Blob> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('No se pudo rasterizar el SVG a PNG.'));
    el.src = svgDataUrl;
  });
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexto canvas no disponible.');
  ctx.drawImage(img, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
  if (!blob) throw new Error('No se pudo generar el archivo PNG.');
  return blob;
}

/**
 * Crea una pista de audio ambiente sutil y libre de derechos usando Web Audio API
 * para mezclar directamente dentro de la exportación WebM.
 */
export function startFreeAudioBed(mood: FreeAudioMood): {
  stream: MediaStream | null;
  stop: () => void;
} {
  if (mood === 'none' || typeof window === 'undefined') {
    return { stream: null, stop: () => undefined };
  }
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    return { stream: null, stop: () => undefined };
  }

  try {
    const ctx = new AudioCtx();
    const dest = ctx.createMediaStreamDestination();
    const master = ctx.createGain();
    master.gain.value = mood === 'energetic' ? 0.08 : 0.06;
    master.connect(dest);

    const freqs =
      mood === 'corporate'
        ? [220, 277.18, 329.63]
        : mood === 'energetic'
          ? [196, 246.94, 293.66, 392]
          : [174.61, 220, 261.63];

    const oscs: OscillatorNode[] = [];
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = mood === 'energetic' ? 'triangle' : 'sine';
      osc.frequency.value = f;
      g.gain.value = 1 / freqs.length;
      osc.connect(g);
      g.connect(master);
      osc.start();
      oscs.push(osc);
    }

    let timer: number | undefined;
    if (mood === 'energetic') {
      let high = false;
      timer = window.setInterval(() => {
        high = !high;
        master.gain.setTargetAtTime(high ? 0.1 : 0.045, ctx.currentTime, 0.08);
      }, 450);
    }

    return {
      stream: dest.stream,
      stop: () => {
        if (timer) window.clearInterval(timer);
        oscs.forEach((o) => {
          try {
            o.stop();
          } catch {
            // ignore
          }
        });
        void ctx.close().catch(() => undefined);
      },
    };
  } catch {
    return { stream: null, stop: () => undefined };
  }
}
