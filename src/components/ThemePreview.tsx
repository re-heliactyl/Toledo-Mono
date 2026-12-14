import type { ThemePreviewPalette } from '@/hooks/useTheme';

// Miniature dashboard mock rendered from a theme's preview palette.
// Colors come from the backend registry and are validated as hex before use.

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

function safeColor(value: string | undefined, fallback: string): string {
  return typeof value === 'string' && HEX_COLOR.test(value) ? value : fallback;
}

export interface ThemePreviewProps {
  preview?: Partial<ThemePreviewPalette>;
}

export function ThemePreview({ preview }: ThemePreviewProps) {
  const inset = preview?.layout === 'inset';
  const background = safeColor(preview?.background, '#08090c');
  const surface = safeColor(preview?.surface, '#202229');
  const border = safeColor(preview?.border, '#2e3337');
  const accent = safeColor(preview?.accent, '#ffffff');
  const muted = safeColor(preview?.muted, '#95a1ad');
  const frame = inset ? surface : background;

  return (
    <div
      aria-hidden="true"
      className="flex h-24 w-full overflow-hidden rounded-md border"
      style={{ backgroundColor: frame, borderColor: border }}
    >
      <div className="flex w-1/4 flex-col gap-1.5 p-2">
        <div className="h-1.5 w-3/4 rounded-sm" style={{ backgroundColor: muted, opacity: 0.6 }} />
        <div className="h-1.5 w-full rounded-sm" style={{ backgroundColor: surface, filter: inset ? 'brightness(1.4)' : undefined }} />
        <div className="h-1.5 w-2/3 rounded-sm" style={{ backgroundColor: muted, opacity: 0.3 }} />
        <div className="h-1.5 w-1/2 rounded-sm" style={{ backgroundColor: muted, opacity: 0.3 }} />
      </div>
      <div
        className="flex flex-1 flex-col gap-1.5 p-2"
        style={inset
          ? { backgroundColor: background, margin: 4, marginLeft: 0, borderRadius: 6, border: `1px solid ${border}` }
          : { borderLeft: `1px solid ${border}` }}
      >
        <div className="h-2 w-1/3 rounded-sm" style={{ backgroundColor: muted, opacity: 0.7 }} />
        <div className="flex flex-1 gap-1.5">
          <div className="flex-1 rounded-sm border" style={{ backgroundColor: surface, borderColor: border }} />
          <div className="flex-1 rounded-sm border" style={{ backgroundColor: surface, borderColor: border }} />
        </div>
        <div className="h-2 w-8 self-end rounded-sm" style={{ backgroundColor: accent }} />
      </div>
    </div>
  );
}
