
import React, { useState, useRef, ChangeEvent, useEffect, useCallback } from 'react';
import { Canvas, type CanvasHandle } from './view/Canvas';
import { ControlPanel } from './view/ControlPanel';
import type { PoseData, DisplayMode, BlendMode, PhysicsUpdateOptions } from './core/types';
import type { Skin } from './view/drawing';
import { 
  T_POSE,
  createImplodedPose
} from './core/kinematics';
import { useHistory } from './hooks/useHistory';
import { usePlayback } from './hooks/usePlayback';
import { usePhysics } from './hooks/usePhysics';
import { useSpringAnimation } from './hooks/useSpringAnimation';

// The state managed by useHistory will now be the entire timeline structure.
interface TimelineState {
  keyframes: PoseData[];
  currentFrame: number;
}

// --- Local Storage Persistence ---
const SESSION_STORAGE_KEY = 'pyxl-puppet-session';

const getInitialState = (): TimelineState => {
  try {
    const savedStateJSON = localStorage.getItem(SESSION_STORAGE_KEY);
    if (savedStateJSON) {
      const savedState = JSON.parse(savedStateJSON) as TimelineState;
      // Basic validation
      if (savedState && Array.isArray(savedState.keyframes) && typeof savedState.currentFrame === 'number') {
        // More robust validation: ensure at least one keyframe exists
        if (savedState.keyframes.length > 0) {
          return savedState;
        }
      }
    }
  } catch (error) {
    console.error("Could not load state from localStorage", error);
    // On error, clear the potentially corrupted item
    localStorage.removeItem(SESSION_STORAGE_KEY);
  }

  // Fallback to default state
  return {
    keyframes: [T_POSE],
    currentFrame: 0,
  };
};

export function App() {
  const { 
    state: timelineState, 
    setState: setTimelineState, 
    undo, 
    redo, 
    canUndo, 
    canRedo 
  } = useHistory<TimelineState>(getInitialState());

  // Effect to save state to localStorage whenever it changes
  useEffect(() => {
    try {
      const dataStr = JSON.stringify(timelineState);
      localStorage.setItem(SESSION_STORAGE_KEY, dataStr);
    } catch (error) {
      console.error("Failed to save session to localStorage:", error);
    }
  }, [timelineState]);

  const [selectedPartKey, setSelectedPartKey] = useState<string | null>(null);
  const [showSplash, setShowSplash] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false); // Playback state
  const [isPhysicsEnabled, setIsPhysicsEnabled] = useState(false); // Physics state
  const [isSymmetryLocked, setIsSymmetryLocked] = useState(false);
  const [skin, setSkin] = useState<Skin>('ink');
  const [totalTokens, setTotalTokens] = useState(0);
  const [pendingTokens, setPendingTokens] = useState(0);
  
  // --- Animation State ---
  const [isImploded, setIsImploded] = useState(false);
  const [animationTarget, setAnimationTarget] = useState<'imploded' | 'exploded' | null>(null);
  const poseBeforeAnimation = useRef(timelineState.keyframes[timelineState.currentFrame]);

  // --- Reference Image State ---
  const [referenceImage, setReferenceImage] = useState<string | null>(null);
  const [displayMode, setDisplayMode] = useState<DisplayMode>('backdrop');
  const [blendMode, setBlendMode] = useState<BlendMode>('solid');
  const [traceMode, setTraceMode] = useState<boolean>(false);

  const canvasRef = useRef<CanvasHandle>(null);
  const animationFileInputRef = useRef<HTMLInputElement>(null);
  const imageFileInputRef = useRef<HTMLInputElement>(null);
  
  const currentPose = timelineState.keyframes[timelineState.currentFrame];

  const handlePoseCommit = useCallback((newPose: PoseData) => {
    setTimelineState(currentTimeline => {
      const newKeyframes = [...currentTimeline.keyframes];
      newKeyframes[currentTimeline.currentFrame] = newPose;
      return { ...currentTimeline, keyframes: newKeyframes };
    });
  }, [setTimelineState]);


  const handleSelectPart = (key: string) => {
    setSelectedPartKey(key);
  };

  const handleTogglePhysics = () => {
    if (!isPhysicsEnabled) {
      // Start physics from the current pose.
      setIsPhysicsEnabled(true);
      // And ensure playback is stopped.
      setIsPlaying(false);
    } else {
      // Just turn it off.
      setIsPhysicsEnabled(false);
    }
  };

  const handleToggleImplode = () => {
    setIsPlaying(false);
    setIsPhysicsEnabled(false);
    poseBeforeAnimation.current = currentPose;
    setAnimationTarget(isImploded ? 'exploded' : 'imploded');
  };
  
  // --- Timeline Handlers ---
  const handleSelectFrame = (index: number) => {
    setIsPhysicsEnabled(false);
    setIsPlaying(false);
    setTimelineState({ ...timelineState, currentFrame: index });
  };

  const handleAddFrame = () => {
    setIsPhysicsEnabled(false);
    setIsPlaying(false);
    const newKeyframes = [...timelineState.keyframes];
    newKeyframes.splice(timelineState.currentFrame + 1, 0, timelineState.keyframes[timelineState.currentFrame]);
    setTimelineState({
      keyframes: newKeyframes,
      currentFrame: timelineState.currentFrame + 1
    });
  };
  
  const handleDeleteFrame = () => {
    if (timelineState.keyframes.length <= 1) return;
    setIsPhysicsEnabled(false);
    setIsPlaying(false);
    const newKeyframes = [...timelineState.keyframes];
    newKeyframes.splice(timelineState.currentFrame, 1);
    const newCurrentFrame = Math.min(timelineState.currentFrame, newKeyframes.length - 1);
    setTimelineState({
      keyframes: newKeyframes,
      currentFrame: newCurrentFrame
    });
  };

  const handleTogglePlay = () => {
    if (isPhysicsEnabled) setIsPhysicsEnabled(false);
    if (timelineState.keyframes.length > 1) {
      setIsPlaying(p => !p);
    }
  };

  // --- Save/Load/Export Handlers ---
  const handleSave = () => {
    try {
      const dataStr = JSON.stringify(timelineState, null, 2);
      const dataBlob = new Blob([dataStr], { type: "application/json" });
      const url = URL.createObjectURL(dataBlob);
      const link = document.createElement('a');
      link.download = 'pyxl-puppet-animation.json';
      link.href = url;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Failed to save animation:", error);
      alert("Could not save the animation file.");
    }
  };
  
  const handleExport = () => {
    canvasRef.current?.exportAsPng();
  };

  const handleLoadClick = () => {
    animationFileInputRef.current?.click();
  };

  const handleFileLoad = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result;
        if (typeof text !== 'string') throw new Error("File content is not text");
        const loadedState = JSON.parse(text) as TimelineState;
        
        // Basic validation to ensure the file is in the correct format
        if (loadedState && Array.isArray(loadedState.keyframes) && typeof loadedState.currentFrame === 'number') {
          setIsPlaying(false);
          setIsPhysicsEnabled(false);
          setTimelineState(loadedState, true); // Use a new method to replace history
        } else {
          alert("Invalid file format.");
        }
      } catch (error) {
        console.error("Failed to load or parse file:", error);
        alert("Failed to load file. It may be corrupted or in the wrong format.");
      }
    };
    reader.readAsText(file);
    event.target.value = ''; // Reset input to allow loading the same file again
  };
  
  // --- Reference Image Handlers ---
  const handleImageUploadClick = () => {
    imageFileInputRef.current?.click();
  };

  const handleImageFileLoad = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      if (referenceImage?.startsWith('blob:')) {
        URL.revokeObjectURL(referenceImage);
      }
      const url = URL.createObjectURL(file);
      setReferenceImage(url);
    }
    event.target.value = '';
  };

  const handleClearImage = () => {
    if (referenceImage) {
      if (referenceImage.startsWith('blob:')) {
        URL.revokeObjectURL(referenceImage);
      }
      setReferenceImage(null);
      setDisplayMode('backdrop');
      setBlendMode('solid');
      setTraceMode(false);
    }
  };

  const handleToggleTraceMode = () => {
    setTraceMode(t => !t);
  };

  // --- Pose Computation ---
  const animatedPose = usePlayback({
    keyframes: timelineState.keyframes,
    isPlaying,
    startFrame: timelineState.currentFrame
  });

  const implodedPose = createImplodedPose();
    
  const springAnimPose = useSpringAnimation({
      from: poseBeforeAnimation.current,
      to: animationTarget === 'imploded' ? implodedPose : poseBeforeAnimation.current,
      isPlaying: animationTarget !== null,
      mode: 'SYMMETRICAL',
      onComplete: () => {
          if (animationTarget === 'imploded') {
              handlePoseCommit(implodedPose);
              setIsImploded(true);
          } else {
              handlePoseCommit(poseBeforeAnimation.current);
              setIsImploded(false);
          }
          setAnimationTarget(null);
      }
  });
  
  const poseForAnimateOrSelect = isPlaying ? animatedPose : currentPose;
  const poseToShow = animationTarget !== null ? springAnimPose : poseForAnimateOrSelect;
  
  const { pose: physicalPose } = usePhysics({
    targetPose: poseToShow,
    isEnabled: isPhysicsEnabled,
  });

  const poseForCanvas = isPhysicsEnabled ? physicalPose : poseToShow;
  const isInteractionDisabled = isPhysicsEnabled || animationTarget !== null;

  return (
    <div 
      className={`flex h-screen w-screen bg-[#F4F1DE] overflow-hidden font-sans select-none flex-col`}
      onMouseDown={() => { if (showSplash) setShowSplash(false); }}
    >
      <ControlPanel 
        onUndo={undo} 
        onRedo={redo} 
        canUndo={canUndo} 
        canRedo={canRedo}
        onSetPose={handlePoseCommit}
        onTogglePhysics={handleTogglePhysics}
        isPhysicsEnabled={isPhysicsEnabled}
        onToggleImplode={handleToggleImplode}
        isImploded={isImploded}
        isInteractionDisabled={isInteractionDisabled}
        isSymmetryLocked={isSymmetryLocked}
        onToggleSymmetry={setIsSymmetryLocked}
        keyframesCount={timelineState.keyframes.length}
        currentFrame={timelineState.currentFrame}
        onSelectFrame={handleSelectFrame}
        onAddFrame={handleAddFrame}
        onDeleteFrame={handleDeleteFrame}
        isPlaying={isPlaying}
        onTogglePlay={handleTogglePlay}
        onSave={handleSave}
        onLoad={handleLoadClick}
        onExport={handleExport}
        onUploadClick={handleImageUploadClick}
        onClearImage={handleClearImage}
        hasImage={!!referenceImage}
        displayMode={displayMode}
        onSetDisplayMode={setDisplayMode}
        blendMode={blendMode}
        onSetBlendMode={setBlendMode}
        traceMode={traceMode}
        onToggleTraceMode={handleToggleTraceMode}
        skin={skin}
        onSetSkin={setSkin}
        totalTokens={totalTokens}
        pendingTokens={pendingTokens}
      />
      <div className="flex-1 flex items-center justify-center relative min-h-0">
        {showSplash && (
          <div className="absolute inset-0 flex items-start justify-center pt-16 pointer-events-none z-10">
            <h1 className="text-7xl text-[#1C2A24] select-none font-medieval">
              Pyxl.Puppyt
            </h1>
          </div>
        )}

        <Canvas 
          ref={canvasRef}
          pose={poseForCanvas} 
          onPoseCommit={handlePoseCommit} 
          selectedPartKey={selectedPartKey}
          onSelectPart={handleSelectPart}
          onDeselect={() => setSelectedPartKey(null)}
          isInteractionDisabled={isInteractionDisabled}
          isSymmetryLocked={isSymmetryLocked}
          referenceImage={referenceImage}
          displayMode={displayMode}
          blendMode={blendMode}
          traceMode={traceMode}
          skin={skin}
          pendingTokens={pendingTokens}
          setTotalTokens={setTotalTokens}
          setPendingTokens={setPendingTokens}
        />
      </div>
      <input 
        type="file" 
        ref={animationFileInputRef} 
        onChange={handleFileLoad} 
        accept="application/json"
        className="hidden"
      />
       <input 
        type="file" 
        ref={imageFileInputRef} 
        onChange={handleImageFileLoad} 
        accept="image/png, image/jpeg, image/webp"
        className="hidden"
      />
    </div>
  );
}