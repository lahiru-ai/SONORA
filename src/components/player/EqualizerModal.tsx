import React, { useState } from 'react';
import { RotateCcw, Save, X } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { BUILTIN_EQ_PRESETS, EQ_LABELS } from '@/services/audioEngine';
import { cn } from '@/utils/format';

export const EqualizerModal: React.FC = () => {
  const {
    showEqModal,
    setShowEqModal,
    settings,
    applyEqPreset,
    updateEqValues,
    saveCustomEqPreset,
    resetEq,
  } = useAppStore();

  const [presetName, setPresetName] = useState('');
  const [showSaveInput, setShowSaveInput] = useState(false);

  if (!showEqModal || !settings) return null;

  const allPresets = [...BUILTIN_EQ_PRESETS, ...(settings.eqCustomPresets || [])];
  const gains = settings.eqGains || [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

  const handleBandChange = (idx: number, val: number) => {
    const next = [...gains];
    next[idx] = val;
    updateEqValues({ enabled: true, gains: next });
  };

  const handleSaveCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetName.trim()) return;
    await saveCustomEqPreset(presetName.trim());
    setPresetName('');
    setShowSaveInput(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#181818] border border-white/10 rounded-xl w-full max-w-2xl shadow-2xl overflow-hidden">
        <div className="p-5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold text-white">10-Band Equalizer</h2>
            <button
              onClick={() => updateEqValues({ enabled: !settings.eqEnabled })}
              className={cn(
                'px-3 py-1 rounded-full text-xs font-semibold transition-colors',
                settings.eqEnabled
                  ? 'bg-[#1db954] text-black'
                  : 'bg-[#2a2a2a] text-[#b3b3b3] hover:text-white'
              )}
            >
              {settings.eqEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowSaveInput((v) => !v)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#242424] hover:bg-[#2f2f2f] text-xs font-medium text-white transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              Save Preset
            </button>
            <button
              onClick={() => resetEq()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#242424] hover:bg-[#2f2f2f] text-xs font-medium text-[#b3b3b3] hover:text-white transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
            <button
              onClick={() => setShowEqModal(false)}
              className="p-1.5 rounded-md hover:bg-white/10 text-[#b3b3b3] hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-6">
          {showSaveInput && (
            <form onSubmit={handleSaveCustom} className="flex items-center gap-2 bg-[#242424] p-3 rounded-lg">
              <input
                autoFocus
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder="Enter custom preset name..."
                className="flex-1 bg-[#121212] text-white text-sm px-3 py-1.5 rounded border border-white/15 focus:outline-none focus:border-[#1db954]"
              />
              <button
                type="submit"
                className="px-4 py-1.5 rounded bg-[#1db954] text-black text-xs font-bold hover:bg-[#1ed760]"
              >
                Save
              </button>
            </form>
          )}

          {/* Presets */}
          <div className="flex flex-wrap gap-2">
            {allPresets.map((preset) => (
              <button
                key={preset.id}
                onClick={() => applyEqPreset(preset.id)}
                className={cn(
                  'px-3 py-1.5 rounded-full text-xs font-medium transition-colors',
                  settings.eqActivePreset === preset.id && settings.eqEnabled
                    ? 'bg-[#1db954] text-black font-semibold'
                    : 'bg-[#242424] text-[#b3b3b3] hover:text-white hover:bg-[#2f2f2f]'
                )}
              >
                {preset.name}
              </button>
            ))}
          </div>

          {/* 10 Frequency Bands */}
          <div className="grid grid-cols-10 gap-2 bg-[#121212] p-4 rounded-xl border border-white/5">
            {EQ_LABELS.map((label, idx) => (
              <div key={label} className="flex flex-col items-center gap-2">
                <span className="text-[10px] text-[#b3b3b3] tabular-nums">
                  {gains[idx] > 0 ? `+${gains[idx]}` : gains[idx]} dB
                </span>
                <div className="h-36 flex items-center justify-center">
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={0.5}
                    value={gains[idx] ?? 0}
                    onChange={(e) => handleBandChange(idx, Number(e.target.value))}
                    className="w-32 -rotate-90 accent-[#1db954] cursor-pointer"
                  />
                </div>
                <span className="text-[11px] font-medium text-white/80">{label}</span>
              </div>
            ))}
          </div>

          {/* Bass, Treble, Volume Gain */}
          <div className="grid grid-cols-3 gap-4">
            <div className="bg-[#121212] p-3.5 rounded-lg border border-white/5">
              <div className="flex justify-between text-xs mb-2">
                <span className="text-[#b3b3b3]">Bass</span>
                <span className="text-white font-medium tabular-nums">
                  {settings.eqBass > 0 ? `+${settings.eqBass}` : settings.eqBass} dB
                </span>
              </div>
              <input
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={settings.eqBass || 0}
                onChange={(e) => updateEqValues({ enabled: true, bass: Number(e.target.value) })}
                className="w-full accent-[#1db954] cursor-pointer"
              />
            </div>

            <div className="bg-[#121212] p-3.5 rounded-lg border border-white/5">
              <div className="flex justify-between text-xs mb-2">
                <span className="text-[#b3b3b3]">Treble</span>
                <span className="text-white font-medium tabular-nums">
                  {settings.eqTreble > 0 ? `+${settings.eqTreble}` : settings.eqTreble} dB
                </span>
              </div>
              <input
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={settings.eqTreble || 0}
                onChange={(e) => updateEqValues({ enabled: true, treble: Number(e.target.value) })}
                className="w-full accent-[#1db954] cursor-pointer"
              />
            </div>

            <div className="bg-[#121212] p-3.5 rounded-lg border border-white/5">
              <div className="flex justify-between text-xs mb-2">
                <span className="text-[#b3b3b3]">Volume Gain</span>
                <span className="text-white font-medium tabular-nums">
                  {settings.eqPreamp > 0 ? `+${settings.eqPreamp}` : settings.eqPreamp} dB
                </span>
              </div>
              <input
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={settings.eqPreamp || 0}
                onChange={(e) => updateEqValues({ enabled: true, preamp: Number(e.target.value) })}
                className="w-full accent-[#1db954] cursor-pointer"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
