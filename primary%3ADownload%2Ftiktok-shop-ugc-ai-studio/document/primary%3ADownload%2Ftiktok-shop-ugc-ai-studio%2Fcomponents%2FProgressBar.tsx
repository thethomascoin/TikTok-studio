
import React from 'react';

interface ProgressBarProps {
  progress: number;
  label: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({ progress, label }) => {
  return (
    <div className="w-full space-y-2 mb-6">
      <div className="flex justify-between items-center text-[10px] font-black uppercase tracking-widest text-green-500/70 mono">
        <span>{label}</span>
        <span>{Math.round(progress)}%</span>
      </div>
      <div className="w-full h-1 bg-white/5 rounded-full overflow-hidden border border-white/5">
        <div 
          className="h-full bg-gradient-to-r from-green-500 via-emerald-400 to-green-500 transition-all duration-700 ease-out shadow-[0_0_10px_rgba(34,197,94,0.5)]"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
};
