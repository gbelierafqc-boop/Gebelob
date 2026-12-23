import { AdCreativeRecord } from '../types/gelob';

export type GraphicDimension = '1080x1080' | '1080x1920';

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.length > 0) {
    const last = lines[maxLines - 1];
    if (last.length > 3 && text.length > lines.join(' ').length) {
      lines[maxLines - 1] = `${last.slice(0, -1)}…`;
    }
  }
  return lines;
}

export function renderAdCreativeGraphicDataUrl(params: {
  creative: AdCreativeRecord;
  variant: 'A' | 'B';
  orgName: string;
  dimension: GraphicDimension;
}): string | null {
  if (typeof document === 'undefined') return null;
  const { creative, variant, orgName, dimension } = params;
  const width = 1080;
  const height = dimension === '1080x1920' ? 1920 : 1080;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // High-contrast editorial slate background
  const grad = ctx.createLinearGradient(0, 0, width, height);
  if (variant === 'A') {
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, '#1e293b');
  } else {
    grad.addColorStop(0, '#111827');
    grad.addColorStop(1, '#1e3a8a');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural grid lines
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 2;
  ctx.strokeRect(56, 56, width - 112, height - 112);

  // Accent bar at top
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(56, 56, 220, 10);

  // Brand + Sector Eyebrow
  ctx.fillStyle = '#93c5fd';
  ctx.font = '600 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `${orgName.toUpperCase()}  ·  ${creative.sectorName.toUpperCase()}`.slice(0, 48),
    96,
    136,
  );

  // Main Headline
  const headline = variant === 'A' ? creative.headline : creative.landingHeadline;
  ctx.fillStyle = '#f8fafc';
  const headlineFontSize = dimension === '1080x1920' ? 68 : 60;
  ctx.font = `700 ${headlineFontSize}px system-ui, -apple-system, sans-serif`;
  const headlineLines = wrapCanvasText(ctx, headline, width - 192, 4);
  let y = dimension === '1080x1920' ? 320 : 240;
  for (const line of headlineLines) {
    ctx.fillText(line, 96, y);
    y += headlineFontSize * 1.2;
  }

  // Divider line
  y += 32;
  ctx.fillStyle = 'rgba(148,163,184,0.35)';
  ctx.fillRect(96, y, width - 192, 2);
  y += 64;

  // Primary Copy / Proposal Summary
  const bodyCopy = variant === 'A' ? creative.primaryCopy : creative.variantBCopy;
  ctx.fillStyle = '#cbd5e1';
  const bodyFontSize = dimension === '1080x1920' ? 38 : 34;
  ctx.font = `400 ${bodyFontSize}px system-ui, -apple-system, sans-serif`;
  const bodyLines = wrapCanvasText(ctx, bodyCopy, width - 192, dimension === '1080x1920' ? 8 : 5);
  for (const line of bodyLines) {
    ctx.fillText(line, 96, y);
    y += bodyFontSize * 1.38;
  }

  // Bottom CTA Block
  const ctaY = height - 220;
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(96, ctaY, 540, 88);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 32px system-ui, -apple-system, sans-serif';
  ctx.fillText('Evaluar perfil e inversión', 142, ctaY + 55);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 24px monospace';
  ctx.fillText(
    `VARIANTE ${variant} · ${dimension} · PRE-CALIFICACIÓN`,
    96,
    height - 84,
  );

  return canvas.toDataURL('image/png');
}
