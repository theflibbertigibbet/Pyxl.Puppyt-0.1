
import React, { useState, useEffect, useRef } from 'react';
import { Controls } from './Controls';
import { Timeline, type TimelineProps } from './Timeline';
import type { DisplayMode, BlendMode, PoseData } from '../core/types';
import type { Skin } from './drawing';
import { T_POSE, createShieldPose } from '../core/kinematics';

// --- Icons ---
const FileIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M4 4h10l6 6v10a2 2 0 01-2 2H4a2 2 0 01-2-2V6a2 2 0 012-2z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><path d="M14 4v6h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const RigIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="5" r="1" stroke="currentColor" strokeWidth="2"/><path d="M12 6v6m0 0l-4 4m4-4l4 4m-8 0v6m8-6v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>;
const AppearanceIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 2.69l5.66 5.66a8 8 0 11-11.32 0L12 2.69z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const DynamicsIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const SaveIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><path d="M17 21v-8H7v8M7 3v5h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const LoadIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4m14-7l-5 5-5-5m5 9V3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const ExportIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4m14-7l-5-5-5 5m5 1V15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const TPoseIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 4v6m-7 0h14M12 10v10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const ShieldIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const FeatherIcon = () => ( <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M4 12C4 12 4 11.2317 4.5 10.5C5.5 9 7 7 11 7C15 7 18 10 20 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><path d="M4 16C4 16 4 15.2317 4.5 14.5C5.5 13 7 11 11 11C15 11 18 14 20 16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><path d="M4 20C4 20 4 19.2317 4.5 18.5C5.5 17 7 15 11 15C15 15 18 18 20 20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><path d="M11 7V21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg> );
const ZapIcon = () => ( <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg> );
const UploadIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5m5 9v-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const ClearIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M18 6L6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const BulbOnIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 2a7 7 0 00-7 7c0 4.418 7 13 7 13s7-8.582 7-13a7 7 0 00-7-7z" fill="currentColor"/><circle cx="12" cy="9" r="2.5" fill="#1a1a1a"/></svg>;
const BulbOffIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 2a7 7 0 00-7 7c0 4.418 7 13 7 13s7-8.582 7-13a7 7 0 00-7-7z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const TraceIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 2.5c0 0-5 3.5-5 9.5s5 9.5 5 9.5 5-3.5 5-9.5-5-9.5-5-9.5z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/><circle cx="12" cy="12" r="2" stroke="currentColor" strokeWidth="2"/></svg>;

// --- Sub-Components ---

interface DropdownProps {
  label: React.ReactNode;
  // FIX: Made children optional to satisfy spurious TypeScript errors.
  // The compiler reported this prop as missing, although it was provided in all use cases.
  // This suggests a potential tooling or type inference issue.
  children?: React.ReactNode;
}

function Dropdown({ label, children }: DropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="relative" ref={dropdownRef}>
      <button onClick={() => setIsOpen(o => !o)} className="p-2 rounded-md transition-colors text-white/70 hover:bg-white/10 hover:text-white flex items-center gap-2">
        {label}
      </button>
      {isOpen && (
        <div 
            onClick={() => setIsOpen(false)}
            className="absolute top-full mt-2 w-56 bg-black/70 backdrop-blur-sm rounded-lg shadow-lg z-20 border border-white/10 text-sm font-sans"
        >
          {children}
        </div>
      )}
    </div>
  );
}

interface TokenPanelProps {
    totalTokens: number;
    pendingTokens: number;
}

function TokenPanel({ totalTokens, pendingTokens }: TokenPanelProps) {
    return (
        <div className="bg-black/20 rounded-lg px-4 py-2 flex flex-col items-center font-mono">
            <span className="text-white/50 text-xs tracking-widest">SCORE</span>
            <div>
                <span className="text-white text-lg">{totalTokens.toLocaleString()}</span>
                {pendingTokens > 0 && (
                    <span className="text-red-500/80 text-lg ml-2">
                        +{pendingTokens.toLocaleString()}
                    </span>
                )}
            </div>
        </div>
    );
}

// --- Main Panel ---

interface ControlPanelProps {
    onUndo: () => void;
    onRedo: () => void;
    canUndo: boolean;
    canRedo: boolean;
    onSetPose: (pose: PoseData) => void;
    onTogglePhysics: () => void;
    isPhysicsEnabled: boolean;
    onToggleImplode: () => void;
    isImploded: boolean;
    isInteractionDisabled: boolean;
    isSymmetryLocked: boolean;
    onToggleSymmetry: (isLocked: boolean) => void;
    keyframesCount: number;
    currentFrame: number;
    onSelectFrame: (index: number) => void;
    onAddFrame: () => void;
    onDeleteFrame: () => void;
    isPlaying: boolean;
    onTogglePlay: () => void;
    onSave: () => void;
    onLoad: () => void;
    onExport: () => void;
    onUploadClick: () => void;
    onClearImage: () => void;
    hasImage: boolean;
    displayMode: DisplayMode;
    onSetDisplayMode: (mode: DisplayMode) => void;
    blendMode: BlendMode;
    onSetBlendMode: (mode: BlendMode) => void;
    traceMode: boolean;
    onToggleTraceMode: () => void;
    skin: Skin;
    onSetSkin: (skin: Skin) => void;
    totalTokens: number;
    pendingTokens: number;
}


export function ControlPanel(props: ControlPanelProps) {
    const { skin, onSetSkin, hasImage, displayMode, onSetDisplayMode, blendMode, onSetBlendMode, traceMode, onToggleTraceMode, onUploadClick, onClearImage, onSetPose, isInteractionDisabled, onTogglePhysics, isPhysicsEnabled, onToggleImplode, isImploded, totalTokens, pendingTokens } = props;
    const skins: { id: Skin, name: string }[] = [{ id: 'default', name: 'Default' }, { id: 'pigment', name: 'Pigment' }, { id: 'ink', name: 'Ink' }, { id: 'emperor', name: 'Emperor' }, { id: 'homer', name: 'Homer' }];
    const dropdownButtonClass = "w-full text-left p-2 hover:bg-white/10 rounded-md flex items-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent";
    const activeClass = "text-red-500";
    const selectClass = "bg-white/5 border border-white/10 text-white/90 text-xs rounded-md focus:ring-red-500 focus:border-red-500 block w-full p-1.5";
    const V_SEPARATOR = () => <div className="w-px h-6 bg-white/20"></div>;

    return (
        <div className="w-full h-16 bg-[#1a1a1a] text-white/70 p-2 flex items-center gap-2 font-mono border-b-2 border-black">
            {/* Left Group */}
            <div className="flex items-center gap-2">
                <h1 className="text-xl font-semibold text-white px-2">PYXL.PUPPYT</h1>
                <V_SEPARATOR />
                <Dropdown label={<FileIcon />}>
                    <div className="p-2 flex flex-col gap-1">
                        <button onClick={props.onSave} disabled={props.isPhysicsEnabled} className={dropdownButtonClass}><SaveIcon /> Save Project</button>
                        <button onClick={props.onLoad} disabled={props.isPhysicsEnabled} className={dropdownButtonClass}><LoadIcon /> Load Project</button>
                        <button onClick={props.onExport} className={dropdownButtonClass}><ExportIcon /> Export PNG</button>
                    </div>
                </Dropdown>
                <Controls {...props} />
                <V_SEPARATOR />
                <Dropdown label={<RigIcon />}>
                     <div className="p-2 flex flex-col gap-1">
                        <button onClick={() => onSetPose(T_POSE)} disabled={isInteractionDisabled} className={dropdownButtonClass}><TPoseIcon /> T-Pose</button>
                        <button onClick={() => onSetPose(createShieldPose())} disabled={isInteractionDisabled} className={dropdownButtonClass}><ShieldIcon /> Shield Pose</button>
                    </div>
                </Dropdown>
                <V_SEPARATOR />
                <Dropdown label={<AppearanceIcon />}>
                    <div className="p-2 flex flex-col gap-3">
                         <div>
                            <div className="text-white/50 px-2 pb-1 text-xs">Skin</div>
                            <div className="grid grid-cols-2 gap-1">
                                {skins.map(s => <button key={s.id} onClick={() => onSetSkin(s.id)} className={`px-2 py-1 text-xs rounded ${skin === s.id ? 'bg-red-500 text-white' : 'bg-white/5 hover:bg-white/10'}`}>{s.name}</button>)}
                            </div>
                         </div>
                         <div>
                            <div className="text-white/50 px-2 pb-1 text-xs flex justify-between items-center"><span>Reference Image</span> <button onClick={onClearImage} disabled={!hasImage} className="hover:text-white disabled:text-white/30"><ClearIcon/></button></div>
                            <button onClick={onUploadClick} className={dropdownButtonClass}><UploadIcon /> Upload Image...</button>
                            {hasImage && <div className="flex items-center gap-2 mt-2">
                                <button onClick={() => onSetDisplayMode('backdrop')} className={`p-1 rounded ${displayMode === 'backdrop' ? activeClass : ''} hover:bg-white/10`} title="Backdrop"><BulbOffIcon /></button>
                                <button onClick={() => onSetDisplayMode('projection')} className={`p-1 rounded ${displayMode === 'projection' ? activeClass : ''} hover:bg-white/10`} title="Projection"><BulbOnIcon /></button>
                                <select value={blendMode} onChange={(e) => onSetBlendMode(e.target.value as BlendMode)} className={selectClass + " flex-grow"}>
                                    <option value="solid">Solid</option><option value="loom">Loom</option><option value="film">Film</option><option value="vivid">Vivid</option><option value="stencil">Stencil</option>
                                </select>
                                <button onClick={onToggleTraceMode} className={`p-1 rounded ${traceMode ? activeClass : ''} hover:bg-white/10`} title="Trace Mode"><TraceIcon /></button>
                            </div>}
                         </div>
                    </div>
                </Dropdown>
                 <V_SEPARATOR />
                <Dropdown label={<DynamicsIcon />}>
                    <div className="p-2 flex flex-col gap-1">
                        <button onClick={onTogglePhysics} className={`${dropdownButtonClass} ${isPhysicsEnabled ? activeClass : ''}`}><FeatherIcon />{isPhysicsEnabled ? 'Stop Ragdoll' : 'Start Ragdoll'}</button>
                        <button onClick={onToggleImplode} className={`${dropdownButtonClass} ${isImploded ? activeClass : ''}`}><ZapIcon />{isImploded ? 'Explode' : 'Implode'}</button>
                    </div>
                </Dropdown>
            </div>

            <div className="flex-grow min-w-[2rem]"></div>
            <TokenPanel totalTokens={totalTokens} pendingTokens={pendingTokens} />
            <div className="flex-grow min-w-[2rem]"></div>
            
            <Timeline {...props} />
        </div>
    );
}