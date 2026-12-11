import React, { useState } from 'react';
import { Download, WifiOff } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { useOnlineStatus, usePWAInstall } from '@/src/hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <Button
        variant="outline"
        size="sm"
        onClick={() => void install()}
        className="whitespace-nowrap shrink-0"
      >
        <Download className="h-4 w-4" />
        {!compact && <span>Install App</span>}
      </Button>
    );
  }

  if (isIOS) {
    return (
      <>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setShowGuide(true)}
          className="whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4" />
          {!compact && <span>Install</span>}
        </Button>
        <Dialog open={showGuide} onOpenChange={setShowGuide}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Install PsychRx on iPhone or iPad</DialogTitle>
              <DialogDescription>
                Add PsychRx to your home screen for full-screen clinical access and offline caching.
              </DialogDescription>
            </DialogHeader>
            <ol className="space-y-2 text-sm text-foreground list-decimal pl-5">
              <li>Tap the Share icon in the Safari browser toolbar.</li>
              <li>Scroll through the action sheet and select Add to Home Screen.</li>
              <li>Confirm the name PsychRx and tap Add.</li>
            </ol>
            <div className="mt-5 flex justify-end">
              <Button variant="default" size="sm" onClick={() => setShowGuide(false)}>
                Close
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-md border border-amber-700/30 bg-amber-950 px-3.5 py-2 text-xs font-medium text-amber-100 shadow-md"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-amber-300" />
      <span>Offline mode active — viewing cached reference data.</span>
    </div>
  );
};
