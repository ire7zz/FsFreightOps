import {useCallback, useEffect, useState} from 'react';
import {check, type Update} from '@tauri-apps/plugin-updater';
import {relaunch} from '@tauri-apps/plugin-process';
import {isTauri} from '../tauriBridge';

type Phase = 'idle' | 'available' | 'downloading' | 'ready' | 'error';

/** Checks GitHub for a newer version on startup and lets the user install it with one click.
 *  Other parts of the app can trigger a manual check with: window.dispatchEvent(new Event('fsf-check-updates')) */
export default function UpdateBanner() {
  const [update, setUpdate] = useState<Update | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0);
  const [note, setNote] = useState<string | null>(null);

  const runCheck = useCallback(async (manual: boolean) => {
    try {
      const found = await check();
      if (found) {
        setUpdate(found);
        setPhase('available');
        setNote(null);
      } else if (manual) {
        setNote("You're on the latest version.");
        setTimeout(() => setNote(null), 4000);
      }
    } catch {
      if (manual) {
        setNote('Could not check for updates (offline or release not found).');
        setTimeout(() => setNote(null), 5000);
      }
    }
  }, []);

  useEffect(() => {
    if (!isTauri) return;
    const t = setTimeout(() => runCheck(false), 4000);
    const onManual = () => runCheck(true);
    window.addEventListener('fsf-check-updates', onManual);
    return () => {
      clearTimeout(t);
      window.removeEventListener('fsf-check-updates', onManual);
    };
  }, [runCheck]);

  const install = async () => {
    if (!update) return;
    setPhase('downloading');
    let total = 0;
    let done = 0;
    try {
      await update.downloadAndInstall((event) => {
        if (event.event === 'Started') total = event.data.contentLength ?? 0;
        if (event.event === 'Progress') {
          done += event.data.chunkLength;
          if (total > 0) setProgress(Math.round((done / total) * 100));
        }
      });
      setPhase('ready');
      await relaunch();
    } catch {
      setPhase('error');
    }
  };

  if (!isTauri) return null;

  if (note) {
    return (
      <div className="fixed bottom-4 right-4 z-[9999] rounded-lg border border-slate-600 bg-slate-900/95 px-4 py-3 text-sm text-slate-100 shadow-xl">
        {note}
      </div>
    );
  }

  if (phase === 'idle' || !update) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[9999] w-80 rounded-lg border border-amber-500/50 bg-slate-900/95 p-4 text-sm text-slate-100 shadow-xl">
      <div className="font-semibold text-amber-400">Update available: v{update.version}</div>
      {update.body && <p className="mt-1 max-h-24 overflow-y-auto whitespace-pre-line text-slate-300">{update.body}</p>}
      {phase === 'available' && (
        <div className="mt-3 flex gap-2">
          <button onClick={install} className="rounded bg-amber-500 px-3 py-1.5 font-semibold text-slate-900 hover:bg-amber-400">
            Update now
          </button>
          <button onClick={() => setPhase('idle')} className="rounded border border-slate-600 px-3 py-1.5 hover:bg-slate-800">
            Later
          </button>
        </div>
      )}
      {phase === 'downloading' && (
        <div className="mt-3">
          <div className="h-2 overflow-hidden rounded bg-slate-700">
            <div className="h-full bg-amber-500 transition-all" style={{width: `${progress}%`}} />
          </div>
          <div className="mt-1 text-xs text-slate-400">Downloading… {progress}%</div>
        </div>
      )}
      {phase === 'ready' && <div className="mt-3 text-slate-300">Installed. Restarting…</div>}
      {phase === 'error' && (
        <div className="mt-3 text-red-400">
          Update failed. Please try again later.
          <button onClick={() => setPhase('available')} className="ml-2 underline">Retry</button>
        </div>
      )}
    </div>
  );
}
