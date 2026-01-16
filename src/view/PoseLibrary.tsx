
import React from 'react';
import type { PoseData } from '../core/types';
import { T_POSE, createShieldPose } from '../core/kinematics';

// --- Icons ---
const TPoseIcon = () => ( <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 4V10M12 10H5M12 10H19M12 10V20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg> );
const ShieldIcon = () => ( <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 22C12 22 20 18 20 12V5L12 2L4 5V12C4 18 12 22 12 22Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg> );

export interface PoseLibraryProps {
  onSetPose: (pose: PoseData) => void;
  isInteractionDisabled: boolean;
}

export function PoseLibrary({ onSetPose, isInteractionDisabled }: PoseLibraryProps) {
  const buttonClass = "w-full flex items-center justify-center gap-2 p-2 rounded-md transition-colors text-white/70 bg-white/5 hover:bg-white/10 hover:text-white disabled:opacity-50 disabled:hover:bg-white/5 disabled:cursor-not-allowed";

  return (
    <div className="w-full bg-black/20 rounded-xl p-3 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-white/70 text-sm font-semibold">Pose Library</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => onSetPose(T_POSE)} disabled={isInteractionDisabled} className={buttonClass} title="Set T-Pose">
          <TPoseIcon />
          <span>T-Pose</span>
        </button>
        <button onClick={() => onSetPose(createShieldPose())} disabled={isInteractionDisabled} className={buttonClass} title="Set Shield Pose">
          <ShieldIcon />
          <span>Shield</span>
        </button>
      </div>
    </div>
  );
}
