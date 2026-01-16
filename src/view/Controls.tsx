


import React from 'react';

const UndoIcon = () => ( <svg width="24" height="24" viewBox="0 0 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M10 18L5 13M5 13L10 8M5 13H16C18.7614 13 21 15.2386 21 18V20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg> );
const RedoIcon = () => ( <svg width="24" height="24" viewBox="0 0 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M14 18L19 13M19 13L14 8M19 13H8C5.23858 13 3 15.2386 3 18V20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg> );
const SymmetryIcon = () => ( <svg width="24" height="24" viewBox="0 0 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 4V20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="4 4"/><path d="M8 20C4 16 4 8 8 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><path d="M16 4C20 8 20 16 16 20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg> );

export interface ControlsProps {
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  isPhysicsEnabled: boolean;
  isSymmetryLocked: boolean;
  onToggleSymmetry: (isLocked: boolean) => void;
}

export function Controls({ onUndo, onRedo, canUndo, canRedo, isPhysicsEnabled, isSymmetryLocked, onToggleSymmetry }: ControlsProps) {
  const buttonClass = "p-2 rounded-md transition-colors text-white/70 hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-not-allowed";
  const activeClass = "text-red-500";

  return (
     <div className="flex items-center gap-1">
        <button onClick={onUndo} disabled={!canUndo || isPhysicsEnabled} className={buttonClass} title="Undo" aria-label="Undo"><UndoIcon /></button>
        <button onClick={onRedo} disabled={!canRedo || isPhysicsEnabled} className={buttonClass} title="Redo" aria-label="Redo"><RedoIcon /></button>
        <div className="w-px h-6 bg-white/20 mx-1"></div>
        <button onClick={() => onToggleSymmetry(!isSymmetryLocked)} disabled={isPhysicsEnabled} className={`${buttonClass} ${isSymmetryLocked ? activeClass : ''}`} title="Symmetry Lock"><SymmetryIcon /></button>
     </div>
  );
}