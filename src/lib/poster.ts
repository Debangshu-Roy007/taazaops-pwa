import type { Category } from './types';

export interface PosterOptions {
  shopName: string;
  itemName: string;
  category: Category | string;
  qtyRemaining: number;
  discountBadge: string;
  validUntilText: string;
}

export const POSTER_WIDTH = 1080;
export const POSTER_HEIGHT = 1920;

export const DISCOUNT_PRESETS = [
  '20% OFF',
  'Buy 2 Get 1',
  '30% OFF',
  '50% OFF',
] as const;

export function formatValidityTime(expiresAt: number): string {
  const dt = new Date(expiresAt);
  return `Valid until ${dt.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  })} today`;
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : ['Fresh Batch'];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function renderClearancePoster(
  canvas: HTMLCanvasElement,
  opts: PosterOptions
): void {
  canvas.width = POSTER_WIDTH;
  canvas.height = POSTER_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);

  // Top brand header band (green)
  ctx.fillStyle = '#16a34a';
  ctx.fillRect(0, 0, POSTER_WIDTH, 340);

  // Shop name
  ctx.fillStyle = '#dcfce7';
  ctx.font = '600 38px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FRESH BATCH CLEARANCE', POSTER_WIDTH / 2, 115);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 66px "Plus Jakarta Sans", system-ui, sans-serif';
  const shopLines = wrapLines(ctx, opts.shopName || 'TaazaOps Fresh Mart', 920);
  shopLines.slice(0, 2).forEach((line, i) => {
    ctx.fillText(line, POSTER_WIDTH / 2, 205 + i * 76);
  });

  // Main white poster card
  ctx.fillStyle = '#ffffff';
  drawRoundedRect(ctx, 72, 390, POSTER_WIDTH - 144, 1180, 48);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#e2e8f0';
  ctx.stroke();

  // Category kicker
  ctx.fillStyle = '#15803d';
  ctx.font = '700 34px "DM Sans", system-ui, sans-serif';
  ctx.fillText(
    `${opts.category || 'Fresh Food'}  •  ${opts.qtyRemaining} units left`,
    POSTER_WIDTH / 2,
    495
  );

  // Item Name (hero)
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 92px "Plus Jakarta Sans", system-ui, sans-serif';
  const itemLines = wrapLines(ctx, opts.itemName, 840).slice(0, 3);
  const startY = 630;
  itemLines.forEach((line, idx) => {
    ctx.fillText(line, POSTER_WIDTH / 2, startY + idx * 106);
  });

  // Giant Discount Badge (high-impact orange-red block)
  const badgeY = 960;
  const badgeGrad = ctx.createLinearGradient(140, badgeY, 940, badgeY + 290);
  badgeGrad.addColorStop(0, '#ea580c');
  badgeGrad.addColorStop(1, '#dc2626');
  ctx.fillStyle = badgeGrad;
  drawRoundedRect(ctx, 130, badgeY, POSTER_WIDTH - 260, 290, 40);
  ctx.fill();

  ctx.fillStyle = '#ffedd5';
  ctx.font = '700 32px "DM Sans", system-ui, sans-serif';
  ctx.fillText('LIMITED COUNTER OFFER', POSTER_WIDTH / 2, badgeY + 78);

  ctx.fillStyle = '#ffffff';
  const badgeText = (opts.discountBadge || '20% OFF').trim();
  ctx.font =
    badgeText.length > 10
      ? '800 84px "Plus Jakarta Sans", system-ui, sans-serif'
      : '800 112px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(badgeText, POSTER_WIDTH / 2, badgeY + 208);

  // Validity Banner
  ctx.fillStyle = '#f0fdf4';
  drawRoundedRect(ctx, 130, 1320, POSTER_WIDTH - 260, 165, 28);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#bbf7d0';
  ctx.stroke();

  ctx.fillStyle = '#166534';
  ctx.font = '700 44px "DM Sans", system-ui, sans-serif';
  ctx.fillText(
    opts.validUntilText || 'Valid today while stocks last',
    POSTER_WIDTH / 2,
    1418
  );

  // Footer call-to-action
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 40px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Visit the counter now — Freshness guaranteed', POSTER_WIDTH / 2, 1685);

  ctx.fillStyle = '#64748b';
  ctx.font = '500 30px "DM Sans", system-ui, sans-serif';
  ctx.fillText('Zero-Waste Freshness Alert  •  TaazaOps', POSTER_WIDTH / 2, 1765);
}

export async function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not export poster PNG'));
    }, 'image/png');
  });
}

export async function shareOrDownloadPoster(
  canvas: HTMLCanvasElement,
  filename: string,
  title: string,
  text: string,
  forceDownload = false
): Promise<'shared' | 'downloaded'> {
  const blob = await canvasToPngBlob(canvas);
  const file = new File([blob], filename, { type: 'image/png' });

  if (
    !forceDownload &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function'
  ) {
    const shareData: ShareData = { files: [file], title, text };
    if (!navigator.canShare || navigator.canShare({ files: [file] })) {
      try {
        await navigator.share(shareData);
        return 'shared';
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          return 'shared';
        }
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}
