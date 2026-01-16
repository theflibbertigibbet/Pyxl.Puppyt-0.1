
import React from 'react';

const FeatherIcon = () => ( <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M4 12C4 12 4 11.2317 4.5 10.5C5.5 9 7 7 11 7C15 7 18 10 20 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><path d="M4 16C4 16 4 15.2317 4.5 14.5C5.5 13 7 11 11 11C15 11 18 14 20 16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><path d="M4 20C4 20 4 19.2317 4.5 18.5C5.5 17 7 15 11 15C15 15 18 18 20 20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><path d="M11 7V21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg> );
const ZapIcon = () => ( <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg> );

export interface TestControlsProps {
  onTogglePhysics: () => void;
  isPhysicsEnabled: boolean;
  onToggleImplode: () => void;
  isImploded: boolean;
}

export function TestControls({ onTogglePhysics, isPhysicsEnabled, onToggleImplode, isImploded }: TestControlsProps) {
  const buttonClass = "w-full flex items-center justify-center gap-2 p-2 rounded-md transition-colors text-white/70 bg-white/5 hover:bg-white/10 hover:text-white disabled:opacity-50 disabled:hover:bg-white/5 disabled:cursor-not-allowed";

  return (
    <div className="w-full bg-black/20 rounded-xl p-3 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-white/70 text-sm font-semibold">Animation Tests</span>
      </div>
      <div className="flex flex-col gap-2">
        <button onClick={onTogglePhysics} className={`${buttonClass} ${isPhysicsEnabled ? 'text-red-500' : ''}`}>
          <FeatherIcon/>
          <span>{isPhysicsEnabled ? 'Stop Ragdoll' : 'Start Ragdoll'}</span>
        </button>
         <button onClick={onToggleImplode} className={`${buttonClass} ${isImploded ? 'text-red-500' : ''}`}>
          <ZapIcon/>
          <span>{isImploded ? 'Explode' : 'Implode'}</span>
        </button>
      </div>
    </div>
  );
}
