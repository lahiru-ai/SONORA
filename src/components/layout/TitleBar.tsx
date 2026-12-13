import React, { useEffect, useState } from 'react';
import { Copy, Disc3, Minus, Square, X, PictureInPicture2 } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';

export const TitleBar: React.FC = () => {
  const { isMiniPlayer, toggleMiniPlayer, sleepTimerEndsAt } = useAppStore();
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    if (!window.sonoraAPI) return;
    window.sonoraAPI.windowControl('get-state').then((state) => {
      if (state) setIsMaximized(Boolean(state.isMaximized));
    });
    const unsub = window.sonoraAPI.onWindowStateChange((state) => {
      setIsMaximized(Boolean(state.isMaximized));
    });
    return unsub;
  }, []);

  const remainingMin = sleepTimerEndsAt
    ? Math.max(1, Math.ceil((sleepTimerEndsAt - Date.now()) / 60000))
    : null;

  const noDragStyle = { WebkitAppRegion: 'no-drag' } as React.CSSProperties;

  return (
    <header
      className="h-9 bg-black flex items-center justify-between px-3 border-b border-white/5 select-none shrink-0"
      style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      onDoubleClick={() => {
        if (!isMiniPlayer) {
          window.sonoraAPI?.windowControl('maximize');
        }
      }}
    >
      <div className="flex items-center gap-2">
        <Disc3 className="w-4 h-4 text-[#1db954]" />
        <span className="text-xs font-bold tracking-widest text-white/90">SONORA</span>
        {remainingMin !== null && (
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#1db954]/20 text-[#1db954] font-medium">
            Sleep in {remainingMin}m
          </span>
        )}
      </div>

      <div className="flex items-center gap-1" style={noDragStyle}>
        <button
          type="button"
          style={noDragStyle}
          onClick={() => toggleMiniPlayer()}
          title={isMiniPlayer ? 'Restore Full Window' : 'Mini Player'}
          className="p-1.5 rounded hover:bg-white/10 text-white/70 hover:text-white transition-colors"
        >
          <PictureInPicture2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          style={noDragStyle}
          onClick={() => window.sonoraAPI?.windowControl('minimize')}
          title="Minimize"
          className="p-1.5 rounded hover:bg-white/10 text-white/70 hover:text-white transition-colors"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        {!isMiniPlayer && (
          <button
            type="button"
            style={noDragStyle}
            onClick={() => window.sonoraAPI?.windowControl('maximize')}
            title={isMaximized ? 'Restore' : 'Maximize'}
            className="p-1.5 rounded hover:bg-white/10 text-white/70 hover:text-white transition-colors"
          >
            {isMaximized ? <Copy className="w-3 h-3" /> : <Square className="w-3 h-3" />}
          </button>
        )}
        <button
          type="button"
          style={noDragStyle}
          onClick={() => window.sonoraAPI?.windowControl('close')}
          title="Close"
          className="p-1.5 rounded hover:bg-red-500/80 text-white/70 hover:text-white transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};
