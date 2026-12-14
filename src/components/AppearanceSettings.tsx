import { Check, Crown, Loader2, Lock, Palette } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ThemePreview } from '@/components/ThemePreview';
import { useTheme, type ThemePreviewPalette } from '@/hooks/useTheme';
import { useToast } from '@/hooks/use-toast';
import { showApiErrorToast } from '@/lib/api';
import type { ThemeId } from '@/lib/themes';

interface ThemeOptionProps {
  label: string;
  description?: string;
  preview?: ThemePreviewPalette;
  active: boolean;
  disabled: boolean;
  onSelect: () => void;
  badge?: string | null;
}

function ThemeOption({ label, description, preview, active, disabled, onSelect, badge }: ThemeOptionProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      aria-pressed={active}
      className={`group relative flex flex-col gap-3 rounded-lg border p-3 text-left transition active:scale-[0.99] disabled:cursor-not-allowed ${active
        ? 'border-white/40 bg-white/[0.03]'
        : 'border-th-line hover:border-th-line-strong'} ${disabled && !active ? 'opacity-60' : ''}`}
    >
      {preview ? (
        <ThemePreview preview={preview} />
      ) : (
        <div className="flex h-24 w-full items-center justify-center rounded-md border border-dashed border-th-line text-xs text-th-muted">
          Follows the platform default
        </div>
      )}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-white">{label}</span>
            {badge && (
              <span className="rounded border border-th-line px-1.5 py-0.5 text-[0.6rem] uppercase tracking-wider text-th-muted">
                {badge}
              </span>
            )}
          </div>
          {description && <p className="mt-1 text-xs text-th-muted">{description}</p>}
        </div>
        {active && <Check className="h-4 w-4 flex-shrink-0 text-white" />}
      </div>
    </button>
  );
}

export function AppearanceSettings() {
  const { toast } = useToast();
  const {
    isLoading,
    themes,
    defaultTheme,
    allowUserThemes,
    selectedTheme,
    canCustomize,
    setUserTheme,
    isSaving,
  } = useTheme();

  const defaultThemeName = themes.find((theme) => theme.id === defaultTheme)?.name || defaultTheme;

  const handleSelect = async (themeId: ThemeId | null) => {
    if (!canCustomize || isSaving || themeId === selectedTheme) return;
    try {
      await setUserTheme(themeId);
      toast({
        title: 'Theme updated',
        description: themeId ? 'Your personal theme is now active on every device.' : 'You now follow the platform default theme.',
      });
    } catch (error) {
      showApiErrorToast(toast, error, 'Unable to update your theme right now.', 'Theme not saved');
    }
  };

  if (!allowUserThemes && !isLoading) {
    return null;
  }

  return (
    <div className="border border-th-line rounded-lg bg-transparent">
      <div className="p-4 pb-3 border-b border-th-line">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Palette className="w-5 h-5" />
            <h3 className="font-normal text-lg">Appearance</h3>
          </div>
          {isSaving && <Loader2 className="w-4 h-4 animate-spin text-th-muted" />}
        </div>
        <p className="text-sm text-th-muted mt-1">
          Choose the dashboard theme used on your account.
        </p>
      </div>

      <div className="p-4 space-y-4">
        {!canCustomize && !isLoading && (
          <div className="flex flex-col gap-3 rounded-lg border border-th-line bg-th-raised/40 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 h-4 w-4 flex-shrink-0 text-th-muted" />
              <p className="text-sm text-th-muted">
                Personal themes are a <span className="text-white font-medium">God Pack</span> perk. You are currently using the platform default ({defaultThemeName}).
              </p>
            </div>
            <Link
              to="/coins/store"
              className="inline-flex flex-shrink-0 items-center justify-center gap-1.5 rounded-md bg-white px-3 py-1.5 text-xs font-medium text-black transition hover:bg-white/90 active:scale-95"
            >
              <Crown className="h-3.5 w-3.5" />
              Get God Pack
            </Link>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <ThemeOption
            label="Platform default"
            description={`Currently ${defaultThemeName}.`}
            active={selectedTheme === null}
            disabled={!canCustomize || isSaving}
            onSelect={() => handleSelect(null)}
          />
          {themes.map((theme) => (
            <ThemeOption
              key={theme.id}
              label={theme.name ?? theme.id}
              description={theme.description}
              preview={theme.preview}
              badge={theme.id === defaultTheme ? 'Default' : null}
              active={selectedTheme === theme.id}
              disabled={!canCustomize || isSaving}
              onSelect={() => handleSelect(theme.id)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
