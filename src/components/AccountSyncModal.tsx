import React, { useState } from 'react';
import { Check, Copy, Download, Merge, UserCheck, X } from 'lucide-react';
import type { PlayerProgress } from '../data/types';
import { mergeProgressSnapshots } from '../data/progress';

interface AccountSyncModalProps {
  progress: PlayerProgress;
  totalStages: number;
  onUpdateProgress: (next: PlayerProgress) => void;
  onClose: () => void;
}

export function AccountSyncModal({
  progress,
  totalStages,
  onUpdateProgress,
  onClose,
}: AccountSyncModalProps) {
  const [displayName, setDisplayName] = useState(
    progress.profile.mode === 'linked' ? progress.profile.displayName : '',
  );
  const [handle, setHandle] = useState(
    progress.profile.mode === 'linked' ? progress.profile.handle : '',
  );
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);

  const [importText, setImportText] = useState('');
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const clearedCount = Object.values(progress.records).filter((r) => r.cleared).length;
  const totalStars = Object.values(progress.records).reduce((acc, r) => acc + r.stars, 0);

  const handleLinkProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = displayName.trim();
    const trimmedHandle = handle.trim().replace(/^@/, '');
    if (!trimmedName || !trimmedHandle) {
      setProfileError('Enter both a display name and handle to link your profile.');
      setProfileMessage(null);
      return;
    }
    setProfileError(null);
    const now = Date.now();
    onUpdateProgress({
      ...progress,
      profile: {
        mode: 'linked',
        displayName: trimmedName,
        handle: trimmedHandle,
        linkedAt: progress.profile.linkedAt ?? now,
        lastSyncedAt: now,
      },
    });
    setProfileMessage(
      `Linked as ${trimmedName} (@${trimmedHandle}). Unlocked stacks, stars, and best shots stay synced across APK and web.`,
    );
  };

  const handleCopyBundle = async () => {
    const payload = JSON.stringify(progress, null, 2);
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setSyncMessage('Use Download to save your cross-device bundle file.');
    }
  };

  const handleDownloadBundle = () => {
    const blob = new Blob([JSON.stringify(progress, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bellglass-save-${progress.profile.handle || 'guest'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleMergeOfflineBundle = () => {
    setSyncError(null);
    setSyncMessage(null);
    if (!importText.trim()) {
      setSyncError('Paste a Bellglass save JSON bundle before merging.');
      return;
    }
    try {
      const parsed = JSON.parse(importText) as PlayerProgress;
      if (!parsed || typeof parsed !== 'object' || !parsed.records) {
        setSyncError('Invalid save bundle: missing records map.');
        return;
      }
      const merged = mergeProgressSnapshots(progress, parsed);
      const mergedCleared = Object.values(merged.records).filter((r) => r.cleared).length;
      const mergedStars = Object.values(merged.records).reduce((acc, r) => acc + r.stars, 0);
      onUpdateProgress(merged);
      setImportText('');
      setSyncMessage(
        `Merged offline save cleanly: ${mergedCleared}/${totalStages} cleared, ${mergedStars} total stars.`,
      );
    } catch {
      setSyncError('Could not parse JSON. Verify the copied bundle is complete.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#071936]/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-sync-heading"
    >
      <div className="animate-modal-enter pixar-plaque w-full max-w-xl max-h-[90vh] overflow-y-auto cabinet-scroll rounded-2xl bg-[#0F3978] border-2 border-[#F5BA3B] p-6 text-white">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs text-[#C6DFFB] flex items-center gap-2">
              <span>{progress.profile.mode === 'linked' ? 'Linked Account' : 'Guest Play'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                {clearedCount}/{totalStages} Cleared
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular text-[#FFD45E]">{totalStars} Stars</span>
            </div>
            <h2
              id="account-sync-heading"
              className="font-display text-2xl font-bold text-white mt-0.5"
            >
              Account &amp; Offline Save Sync
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close account sync"
            className="pixar-btn-blue w-9 h-9 rounded-xl flex items-center justify-center bg-[#164A9E] hover:bg-[#1E5BBF] border border-[#F5BA3B]/45 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-2 text-xs sm:text-sm text-[#D9EAFF] leading-relaxed">
          Guest progress saves immediately on this device. Link an account and export or merge save bundles to carry unlocked levels, highest stars, and best shot counts between Android APK and web.
        </p>

        <form onSubmit={handleLinkProfile} className="mt-5 space-y-3 border-t border-[#F5BA3B]/25 pt-4">
          <h3 className="text-sm font-bold text-white">Player Profile</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="profile-name" className="block text-xs text-[#C6DFFB] mb-1">
                Display Name
              </label>
              <input
                id="profile-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Maya Sun"
                className="w-full rounded-xl bg-[#0A2552] border border-[#F5BA3B]/35 px-3 py-2 text-sm text-white placeholder:text-[#6E8EC0] focus:outline-none focus:border-[#F5BA3B]"
              />
            </div>
            <div>
              <label htmlFor="profile-handle" className="block text-xs text-[#C6DFFB] mb-1">
                Handle
              </label>
              <input
                id="profile-handle"
                type="text"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="e.g. mayasun"
                className="w-full rounded-xl bg-[#0A2552] border border-[#F5BA3B]/35 px-3 py-2 text-sm text-white placeholder:text-[#6E8EC0] focus:outline-none focus:border-[#F5BA3B]"
              />
            </div>
          </div>

          {profileError && <p className="text-xs text-[#FF9D8D]">{profileError}</p>}
          {profileMessage && <p className="text-xs text-[#9EF0D6]">{profileMessage}</p>}

          <button
            type="submit"
            className="pixar-btn-gold inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F5BA3B] hover:bg-[#FFCA54] text-[#0B2347] text-xs sm:text-sm font-bold cursor-pointer"
          >
            <UserCheck className="w-4 h-4" />
            {progress.profile.mode === 'linked' ? 'Update Linked Account' : 'Link Account'}
          </button>
        </form>

        <div className="mt-6 space-y-3 border-t border-[#F5BA3B]/25 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white">Offline Reconnect Bundle</h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyBundle}
                className="pixar-btn-blue inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#164A9E] hover:bg-[#1E5BBF] border border-[#F5BA3B]/45 text-xs font-semibold text-white cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#9EF0D6]" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy JSON'}
              </button>
              <button
                type="button"
                onClick={handleDownloadBundle}
                className="pixar-btn-blue inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#164A9E] hover:bg-[#1E5BBF] border border-[#F5BA3B]/45 text-xs font-semibold text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="merge-save-json" className="block text-xs text-[#C6DFFB] mb-1">
              Paste Save Bundle to Merge (keeps highest stars &amp; lowest shots per level ID)
            </label>
            <textarea
              id="merge-save-json"
              rows={4}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder='{"version":1,"records":{"lvl-01-opening-wall":{"stageId":"lvl-01-opening-wall","cleared":true,"stars":3,"bestShots":1,...}}}'
              className="w-full rounded-xl bg-[#0A2552] border border-[#F5BA3B]/35 p-3 text-xs font-mono-tabular text-white placeholder:text-[#5B7CB0] focus:outline-none focus:border-[#F5BA3B]"
            />
          </div>

          {syncError && <p className="text-xs text-[#FF9D8D]">{syncError}</p>}
          {syncMessage && <p className="text-xs text-[#9EF0D6]">{syncMessage}</p>}

          <button
            type="button"
            onClick={handleMergeOfflineBundle}
            className="pixar-btn-blue inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#164A9E] hover:bg-[#1E5BBF] border border-[#F5BA3B]/55 text-xs sm:text-sm font-semibold text-[#FFD45E] cursor-pointer"
          >
            <Merge className="w-4 h-4" />
            Merge Offline Save
          </button>
        </div>
      </div>
    </div>
  );
}
