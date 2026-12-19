import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, ChevronRight, LifeBuoy, LogOut } from 'lucide-react';
import { signOut } from '../data';
import { useDashboard } from '../queries';
import { useSettings } from '@/hooks/useSettings';
import { Screen } from '../nav/Screen';
import { ConfirmSheet } from '../nav/Sheet';
import { Section, SkeletonPanel } from '../ui';
import { useAds } from '@/hooks/useAds';
import { PwaAdFreeBadge } from '../ads/PwaAds';

export function Account() {
  const [confirming, setConfirming] = useState(false);
  const { data } = useDashboard();
  const { adsConfig } = useAds();
  const { settings } = useSettings();
  const isTicketsEnabled = settings?.features?.tickets !== false;

  const leave = async () => {
    await signOut();
  };

  return (
    <Screen title="Account">
      <Section title="Profile">
        {data ? (
          <div className="app-panel app-facts">
            <div className="app-fact">
              <div className="app-fact-label">Username</div>
              <div className="app-fact-value">{data.username}</div>
            </div>
            <div className="app-fact">
              <div className="app-fact-label">Plan</div>
              <div className="app-fact-value">{data.plan || '—'}</div>
            </div>
            <div className="app-fact">
              <div className="app-fact-label">Email</div>
              <div className="app-fact-value">{data.email || '—'}</div>
            </div>
            <div className="app-fact">
              <div className="app-fact-label">Coins</div>
              <div className="app-fact-value">{data.coins.toLocaleString('en-US')}</div>
            </div>
            {adsConfig?.enabled && adsConfig.enabledOnPwa && adsConfig.adFree && (
              <div className="app-fact">
                <div className="app-fact-label">Ads</div>
                <div className="app-fact-value">
                  <PwaAdFreeBadge reason={adsConfig.adFreeReason} />
                </div>
              </div>
            )}
          </div>
        ) : (
          <SkeletonPanel rows={2} />
        )}
      </Section>

      <Section delayed>
        <div className="app-panel">
          <Link to="/account/notifications" className="app-row app-row--compact app-row--link">
            <span className="app-row-icon">
              <Bell size={16} />
            </span>
            <span className="app-row-main app-row-name">Notifications</span>
            <ChevronRight size={16} />
          </Link>
          {isTicketsEnabled && (
            <Link to="/support" className="app-row app-row--compact app-row--link">
              <span className="app-row-icon">
                <LifeBuoy size={16} />
              </span>
              <span className="app-row-main app-row-name">Support</span>
              <ChevronRight size={16} />
            </Link>
          )}
        </div>
      </Section>

      <Section delayed>
        <div className="app-panel">
          <button className="app-row app-row--destructive app-row--compact" onClick={() => setConfirming(true)}>
            <span className="app-row-icon">
              <LogOut size={16} />
            </span>
            <span className="app-row-main app-row-name">Sign out</span>
          </button>
        </div>
      </Section>

      <ConfirmSheet
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Sign out?"
        message="You'll need to sign in again to manage your servers from this device."
        confirmLabel="Sign out"
        destructive
        onConfirm={leave}
      />
    </Screen>
  );
}
