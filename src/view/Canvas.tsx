








import React, { useRef, useEffect, useState, forwardRef, useImperativeHandle, useCallback, useLayoutEffect } from 'react';
import type { PoseData, Point, BoneSegment, Skeleton, TargetObject, DisplayMode, BlendMode } from '../core/types';
import { computeSkeleton, getParentWorldAngle, W, H, jointConstraints, clampAngle, L_ARM, L_FOREARM, L_THIGH, L_SHIN, solveIK, hierarchy, BASE_ANGLES, calculateCenterOfMass, T_POSE } from '../core/kinematics';
import { solveFabrik, getClosestJoint } from '../core/ik';
import { drawPart, drawJoints, drawJointMarkers, drawSilhouette, drawWireframe, type Skin } from './drawing';
import { constrainPoseToBounds } from '../utils';

export interface CanvasHandle {
  exportAsPng: () => void;
}

interface CanvasProps {
  pose: PoseData;
  onPoseCommit: (pose: PoseData) => void;
  assets?: { [key: string]: string | null };
  selectedPartKey: string | null;
  onSelectPart: (key: string) => void;
  onDeselect: () => void;
  isInteractionDisabled: boolean;
  isSymmetryLocked: boolean;
  referenceImage: string | null;
  displayMode: DisplayMode;
  blendMode: BlendMode;
  traceMode: boolean;
  skin: Skin;
  pendingTokens: number;
  setTotalTokens: React.Dispatch<React.SetStateAction<number>>;
  setPendingTokens: React.Dispatch<React.SetStateAction<number>>;
}

// --- Theme & constants ---
const PIN_COLOR = '#FF3B30';
const PAPER_COLOR = '#F4F1DE', GRID_COLOR = 'rgba(61, 43, 86, 0.1)';
const GRID_SNAP = 6.25;
const ANGLE_SNAP = (5 * Math.PI) / 180; // 5 degrees
const SMOOTHING_FACTOR = 0.08; // Lowered for a heavier, more viscous "gelatin" feel.
const STIFF_DAMPING_FACTOR = 0.9; // For Alt-drag compensation
const MAX_ROTATION_SPEED = 0.15; // Prevents chaotic spinning on fast drags.

// --- Interaction Helpers ---
const normalizeAngle = (angle: number): number => {
    let newAngle = angle % (2 * Math.PI);
    if (newAngle > Math.PI) {
        newAngle -= 2 * Math.PI;
    } else if (newAngle <= -Math.PI) {
        newAngle += 2 * Math.PI;
    }
    return newAngle;
};

const boneToControlledAction: { [key: string]: { type: 'rotate'; joint: string; pivot: string; } } = { 
    'torso': { type: 'rotate', joint: 'torso', pivot: 'root' }, 
    'waist': { type: 'rotate', joint: 'waist', pivot: 'root' }, 
    'head': { type: 'rotate', joint: 'head', pivot: 'head' }, 
    'left.shoulder': { type: 'rotate', joint: 'left.shoulder', pivot: 'left.shoulder' }, 
    'left.elbow': { type: 'rotate', joint: 'left.elbow', pivot: 'left.elbow' }, 
    'left.hand': { type: 'rotate', joint: 'left.hand', pivot: 'left.hand' }, 
    'right.shoulder': { type: 'rotate', joint: 'right.shoulder', pivot: 'right.shoulder' }, 
    'right.elbow': { type: 'rotate', joint: 'right.elbow', pivot: 'right.elbow' }, 
    'right.hand': { type: 'rotate', joint: 'right.hand', pivot: 'right.hand' }, 
    'left.hip': { type: 'rotate', joint: 'left.hip', pivot: 'left.hip' }, 
    'left.knee': { type: 'rotate', joint: 'left.knee', pivot: 'left.knee' }, 
    'left.foot': { type: 'rotate', joint: 'left.foot', pivot: 'left.foot' }, 
    'right.hip': { type: 'rotate', joint: 'right.hip', pivot: 'right.hip' }, 
    'right.knee': { type: 'rotate', joint: 'right.knee', pivot: 'right.knee' }, 
    'right.foot': { type: 'rotate', joint: 'right.foot', pivot: 'right.foot' } 
};
const lerp = (a: number, b: number, t: number) => a * (1 - t) + b * t;
const recursiveLerp = (a: any, b: any, defaultT: number, dragMode: string | null, path = ''): any => {
    if (typeof a === 'number' && typeof b === 'number') {
        let currentT = defaultT;
        if (dragMode === 'grounded_ik' || dragMode === 'full_body_ik' || dragMode === 'compensate_rotate') {
            const isLimbJoint = ['shoulder', 'elbow', 'hand', 'hip', 'knee', 'foot'].some(p => path.includes(p));
            if (isLimbJoint) {
                currentT = STIFF_DAMPING_FACTOR; // Apply the Stiffness Bias
            }
        }
        return lerp(a, b, currentT);
    }
    if (typeof a === 'object' && a !== null && b !== null) {
        const result: { [key: string]: any } = {};
        for (const key in a) {
            if (key in b) {
                result[key] = recursiveLerp(a[key], b[key], defaultT, dragMode, `${path}.${key}`);
            }
        }
        return result;
    }
    return b;
};
const isClose = (a: any, b: any, threshold = 0.001): boolean => { if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < threshold; if (typeof a === 'object' && a !== null && b !== null) return Object.keys(a).every(key => isClose(a[key], b[key], threshold)); return a === b; }
function distToSegment(p: Point, v: Point, w: Point): number { const l2 = (v.x - w.x) ** 2 + (v.y - w.y) ** 2; if (l2 === 0) return Math.hypot(p.x - v.x, p.y - v.y); let t = ((p.x - v.x) * (w.x - v.x) + (p.y - v.y) * (w.y - v.y)) / l2; t = Math.max(0, Math.min(1, t)); const proj = { x: v.x + t * (w.x - v.x), y: v.y + t * (w.y - v.y) }; return Math.hypot(p.x - proj.x, p.y - proj.y); }


export const Canvas = forwardRef<CanvasHandle, CanvasProps>(({ pose, onPoseCommit, assets, selectedPartKey, onSelectPart, onDeselect, isInteractionDisabled, isSymmetryLocked, referenceImage, displayMode, blendMode, traceMode, skin, pendingTokens, setTotalTokens, setPendingTokens }, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [localPose, setLocalPose] = useState<PoseData>(pose);
  const [draggedPartKey, setDraggedPartKey] = useState<string | null>(null);
  const [activePivot, setActivePivot] = useState<Point | null>(null);
  const [displayedPose, setDisplayedPose] = useState<PoseData>(pose);
  const [ghostPose, setGhostPose] = useState<PoseData | null>(null);
  const animationFrameId = useRef<number | undefined>(undefined);
  const initialDragOffset = useRef<Point>({x:0, y:0});
  const dragModeRef = useRef<'pan' | 'rotate' | 'ik' | 'aim' | 'full_body_ik' | 'grounded_ik' | 'compensate_rotate' | null>(null);
  const controlledJointRef = useRef<string | null>(null);
  const initialPoseRef = useRef<PoseData | null>(null);
  const initialMousePosRef = useRef<Point>({x: 0, y: 0});
  const [pinnedPoints, setPinnedPoints] = useState<{[key: string]: Point} | null>(null);
  const pinnedPointsRef = useRef<{[key: string]: Point} | null>(null);
  const [userPins, setUserPins] = useState<{ [key: string]: Point }>({});
  const ikDriverKeyRef = useRef<string | null>(null);
  const initialDragAngleInfo = useRef<{ mouseAngle: number; localAngle: number } | null>(null);
  const lastMouseAngleRef = useRef<number>(0);
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const lastMousePosForTokenRef = useRef<Point | null>(null);

  useLayoutEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    const observer = new ResizeObserver(entries => {
      const entry = entries[0];
      if (entry) {
        const { width, height } = entry.contentRect;
        const padding = 80;
        const scaleX = (width - padding) / W;
        const scaleY = (height - padding) / H;
        setScale(Math.max(0, Math.min(scaleX, scaleY)));
      }
    });

    observer.observe(wrapper);

    return () => {
      observer.disconnect();
    };
  }, []);
  
  useEffect(() => {
    if (referenceImage) {
        const img = new Image();
        img.onload = () => setLoadedImage(img);
        img.onerror = () => {
            console.error("Failed to load reference image.");
            setLoadedImage(null);
        };
        img.src = referenceImage;
    } else {
        setLoadedImage(null);
    }
  }, [referenceImage]);

  useEffect(() => { setLocalPose(pose); }, [pose]);
  useEffect(() => {
    const animate = (_time: number) => {
      setDisplayedPose(current => {
        if (isClose(current, localPose)) { animationFrameId.current = undefined; return localPose; }
        const nextPose = recursiveLerp(current, localPose, SMOOTHING_FACTOR, dragModeRef.current) as PoseData;
        animationFrameId.current = requestAnimationFrame(animate);
        return nextPose;
      });
    };
    if (!animationFrameId.current && JSON.stringify(displayedPose) !== JSON.stringify(localPose)) {
        animationFrameId.current = requestAnimationFrame(animate);
    }
    return () => { if (animationFrameId.current) cancelAnimationFrame(animationFrameId.current); animationFrameId.current = undefined; };
  }, [localPose, displayedPose]);

  const drawScene = useCallback((ctx: CanvasRenderingContext2D, isExport: boolean) => {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = isExport ? 'transparent' : PAPER_COLOR;
    ctx.fillRect(0, 0, W, H);
    
    // Ghosts disabled as per user request.
    // if (!isExport) {
    //     const puppetRootX = W / 2 + displayedPose.offset.x;
        
    //     const leftGhostOffsetX = puppetRootX / 2 - W / 2;
    //     const rightGhostOffsetX = (puppetRootX + W) / 2 - W / 2;

    //     const ghostPoseLeft: PoseData = { ...T_POSE, offset: { x: leftGhostOffsetX, y: 0 } };
    //     const ghostPoseRight: PoseData = { ...T_POSE, offset: { x: rightGhostOffsetX, y: 0 } };

    //     const ghostSkeletonLeft = computeSkeleton(ghostPoseLeft);
    //     drawWireframe(ctx, ghostSkeletonLeft);
    //     const ghostSkeletonRight = computeSkeleton(ghostPoseRight);
    //     drawWireframe(ctx, ghostSkeletonRight);
    // }

    const mainSkeleton = computeSkeleton(isExport ? pose : displayedPose);

    // Balance ghost disabled as per user request.
    // if (ghostPose && !isExport) {
    //     const ghostSkeleton = computeSkeleton(ghostPose);
    //     drawWireframe(ctx, ghostSkeleton);
    // }

    const drawRefImage = () => {
        if (isExport || !loadedImage) return;
        const canvasAspect = W / H;
        const imageAspect = loadedImage.width / loadedImage.height;
        let drawWidth, drawHeight, offsetX, offsetY;
        if (imageAspect > canvasAspect) {
            drawWidth = W;
            drawHeight = W / imageAspect;
        } else {
            drawHeight = H;
            drawWidth = H * imageAspect;
        }
        offsetX = (W - drawWidth) / 2;
        offsetY = (H - drawHeight) / 2;
        ctx.drawImage(loadedImage, offsetX, offsetY, drawWidth, drawHeight);
    };

    const drawPuppet = () => {
        if (traceMode && !isExport) {
            drawSilhouette(ctx, mainSkeleton);
        } else {
            const order = ['right.hip','right.knee','right.foot','left.hip','left.knee','left.foot','waist','right.shoulder','right.elbow','right.hand','left.shoulder','left.elbow','left.hand','torso','neck','head'];
            order.forEach(key => {
                const bone = mainSkeleton.bones.find(b => b.key === key);
                if (bone) drawPart(ctx, bone, bone.key === selectedPartKey, assets?.[bone.key] ?? null, skin);
            });
        }
    };

    // --- RENDER ORDER ---
    ctx.globalCompositeOperation = 'source-over';
    ctx.filter = 'none';

    if (displayMode === 'backdrop' && loadedImage && !isExport) {
        drawRefImage();
        drawPuppet();
    } else if (displayMode === 'projection' && loadedImage && !isExport) {
        drawPuppet();
        ctx.save();
        ctx.filter = 'blur(8px)';
        ctx.globalAlpha = 0.3;
        ctx.translate(5, 5);
        drawSilhouette(ctx, mainSkeleton, '#000000');
        ctx.restore();
        const blendMap: Record<BlendMode, GlobalCompositeOperation> = { solid: 'source-over', loom: 'difference', film: 'multiply', vivid: 'hard-light', stencil: 'destination-out' };
        ctx.globalCompositeOperation = blendMap[blendMode];
        drawRefImage();
        ctx.globalCompositeOperation = 'source-over';
    } else {
        drawPuppet();
    }

    if (!isExport) {
        ctx.strokeStyle = GRID_COLOR; ctx.lineWidth = 1;
        for (let x = 0; x <= W; x += 50) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
        for (let y = 0; y <= H; y += 50) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
        ctx.save();
        ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H);
        ctx.strokeStyle = PIN_COLOR; ctx.lineWidth = 1; ctx.stroke();
        ctx.restore();
        drawJointMarkers(ctx, mainSkeleton.joints);
        const allPins = { ...userPins, ...pinnedPoints };
        drawJoints(ctx, mainSkeleton.joints, allPins, dragModeRef.current);
        if (activePivot) {
            ctx.fillStyle = PIN_COLOR; ctx.beginPath(); ctx.arc(activePivot.x, activePivot.y, 6, 0, 2 * Math.PI); ctx.fill();
        }
    }
  }, [displayedPose, pose, assets, selectedPartKey, activePivot, pinnedPoints, userPins, loadedImage, displayMode, blendMode, traceMode, ghostPose, skin]);

  useEffect(() => {
    const canvas = canvasRef.current!, ctx = canvas.getContext('2d')!;
    drawScene(ctx, false);
  }, [drawScene]);

  useImperativeHandle(ref, () => ({
    exportAsPng: () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      
      drawScene(ctx, true);
      const dataURL = canvas.toDataURL('image/png');
      drawScene(ctx, false); 

      const link = document.createElement('a');
      link.download = 'pyxl-puppet.png';
      link.href = dataURL;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  }));

  const getMousePos = (e: React.MouseEvent): Point => { 
    const canvas = canvasRef.current;
    if (!canvas || scale === 0) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect(); 
    const x = (e.clientX - rect.left) / scale;
    const y = (e.clientY - rect.top) / scale;
    return { x, y }; 
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (isInteractionDisabled) return;
    const skeleton = computeSkeleton(localPose);
    const pos = getMousePos(e);
    
    // Use the new helper to find the clicked joint accurately.
    const finalClickedKey = getClosestJoint(pos, skeleton, 30);
    
    if (finalClickedKey) {
        lastMousePosForTokenRef.current = pos;
    }

    if (e.shiftKey && finalClickedKey && !['torso', 'waist', 'head', 'neck'].includes(finalClickedKey)) {
        onSelectPart(finalClickedKey);
        setDraggedPartKey(finalClickedKey);
        dragModeRef.current = 'aim';
        controlledJointRef.current = finalClickedKey;
        const pivot = skeleton.joints[finalClickedKey];
        if (pivot) setActivePivot(pivot);
        return;
    }
    
    if (finalClickedKey) {
        onSelectPart(finalClickedKey);
        setDraggedPartKey(finalClickedKey);
        
        const isEndEffector = ['hand', 'foot'].some(part => finalClickedKey.includes(part));
        const isMidLimb = ['elbow', 'knee'].some(part => finalClickedKey.includes(part));
        const isCoreBody = ['head', 'torso', 'waist'].includes(finalClickedKey);
        const isLimbRoot = ['shoulder', 'hip'].some(part => finalClickedKey.includes(part));
        
        if (isLimbRoot && e.altKey) {
            dragModeRef.current = 'compensate_rotate';
            controlledJointRef.current = finalClickedKey;

            const side = finalClickedKey.startsWith('left') ? 'left' : 'right';
            const isArm = finalClickedKey.includes('shoulder');
            const endEffectorKey = isArm ? `${side}.hand` : `${side}.foot`;
            const endEffectorPos = skeleton.joints[endEffectorKey];

            if (endEffectorPos) {
                const pin = { [endEffectorKey]: endEffectorPos };
                pinnedPointsRef.current = pin;
                setPinnedPoints(pin);
            }

            const pivotKey = finalClickedKey;
            const pivot = skeleton.joints[pivotKey];
            if (!pivot) return;
            setActivePivot(pivot);
            initialPoseRef.current = localPose;
            initialMousePosRef.current = pos;
            lastMouseAngleRef.current = Math.atan2(pos.y - pivot.y, pos.x - pivot.x);
        } else if ((isEndEffector || isMidLimb) && (e.altKey || e.metaKey)) {
            dragModeRef.current = 'ik';
            controlledJointRef.current = null;
            setActivePivot(null);
        } else if (isCoreBody && e.altKey) { // Option key: Grounded / Anchor IK
            dragModeRef.current = 'grounded_ik';
            ikDriverKeyRef.current = finalClickedKey;
            
            let pinsToUse: { [key: string]: Point } = {};
            const userPinKeys = Object.keys(userPins);

            if (userPinKeys.length > 0) {
                pinsToUse = { ...userPins };
            } else {
                ['left.foot', 'right.foot'].forEach(key => {
                    const jointPos = skeleton.joints[key];
                    if (jointPos) pinsToUse[key] = jointPos;
                });
            }
            
            pinnedPointsRef.current = pinsToUse;
            setPinnedPoints(pinsToUse);

            initialPoseRef.current = localPose;
            initialMousePosRef.current = pos;
            setActivePivot(null);
        } else if (isCoreBody && e.metaKey) { // Command key: Full Body IK
            dragModeRef.current = 'full_body_ik';
            ikDriverKeyRef.current = finalClickedKey;

            const userPinKeys = Object.keys(userPins);
            let pinsToUse: { [key: string]: Point };

            if (userPinKeys.length > 0) {
                pinsToUse = { ...userPins };
            } else {
                pinsToUse = {};
                const pinKeys = ['left.hand', 'right.hand', 'left.foot', 'right.foot'];
                if (finalClickedKey !== 'head') pinKeys.push('head');
                pinKeys.forEach(key => {
                    const jointPos = skeleton.joints[key];
                    if (jointPos) pinsToUse[key] = jointPos;
                });
            }

            pinnedPointsRef.current = pinsToUse;
            setPinnedPoints(pinsToUse);
            
            initialPoseRef.current = localPose;
            initialMousePosRef.current = pos;
            setActivePivot(null);
        } else {
            const action = boneToControlledAction[finalClickedKey as keyof typeof boneToControlledAction];
            if (action?.type === 'rotate') {
                dragModeRef.current = 'rotate';
                controlledJointRef.current = action.joint;
                const pivotKey = action.pivot || action.joint;
                const pivot = skeleton.joints[pivotKey];
                if (!pivot) return;
                setActivePivot(pivot);
                initialPoseRef.current = localPose;
                initialMousePosRef.current = pos;
                
                // New logic for direct rotation
                let initialLocalAngle = 0;
                const parts = action.joint.split('.');
                if (parts.length === 2) {
                    initialLocalAngle = (localPose as any)[parts[0]][parts[1]];
                } else {
                    initialLocalAngle = (localPose as any)[action.joint];
                }
                
                initialDragAngleInfo.current = {
                    mouseAngle: Math.atan2(pos.y - pivot.y, pos.x - pivot.x),
                    localAngle: initialLocalAngle,
                };
            }
        }
    } else {
        onDeselect();
    }
  };
  
  const handleIk = (skeleton: Skeleton, snappedPos: Point, bypassConstraints: boolean) => {
    if (!draggedPartKey) return;
    
    const side = draggedPartKey.startsWith('left') ? 'left' : 'right' as 'left' | 'right';
    const isArm = ['shoulder', 'elbow', 'hand'].some(part => draggedPartKey.includes(part));
    
    // 1. Determine the kinematic chain to solve.
    const fullChainKeys = isArm 
        ? [`${side}.shoulder`, `${side}.elbow`, `${side}.hand`]
        : [`${side}.hip`, `${side}.knee`, `${side}.foot`];
    
    const draggedPartIndex = fullChainKeys.indexOf(draggedPartKey);
    if (draggedPartIndex === -1) return;

    // The IK chain consists of all joints from the limb root up to and including the dragged part.
    const ikChainKeys = fullChainKeys.slice(0, draggedPartIndex + 1);
    
    const chainPoints = ikChainKeys.map(key => skeleton.joints[key]).filter((p): p is Point => !!p);
    if (chainPoints.length !== ikChainKeys.length) return;
    
    // 2. Solve the chain using FABRIK.
    const solvedChainPoints = solveFabrik(chainPoints, snappedPos);
    
    const newPose = JSON.parse(JSON.stringify(localPose));

    // A map to store the newly computed world angles of the solved chain
    const newWorldAngles: { [key: string]: number } = {};

    // 3. Convert the solved point positions back into local joint angles.
    for (let i = 0; i < ikChainKeys.length; i++) {
        const currentKey = ikChainKeys[i];
        const parentKey = hierarchy[currentKey]?.parent;
        if (!parentKey) continue;
        
        // The parent's world angle is either from a previously solved joint in this chain,
        // or from the original skeleton if the parent is outside the chain.
        const parentWorldAngle = newWorldAngles[parentKey] ?? skeleton.bones.find(b => b.key === parentKey)?.angle ?? 0;

        const currentJointPos = solvedChainPoints[i];
        const nextJointPos = solvedChainPoints[i + 1];

        // The world angle of the current bone is from its position to the next one's.
        // For the last bone in the chain, it aims at the target.
        const targetForAngle = nextJointPos ?? snappedPos;
        const newWorldAngle = Math.atan2(targetForAngle.y - currentJointPos.y, targetForAngle.x - currentJointPos.x);
        newWorldAngles[currentKey] = newWorldAngle;
        
        // Convert world angle to local angle, accounting for parent's rotation and the base T-pose rotation.
        const newLocalAngle = newWorldAngle - parentWorldAngle - (BASE_ANGLES[currentKey] || 0);

        // Update the new pose data. (Angle constraints removed for free rotation)
        const parts = currentKey.split('.');
        if (parts.length === 2) {
            (newPose as any)[parts[0]][parts[1]] = newLocalAngle;
        } else {
            (newPose as any)[currentKey] = newLocalAngle;
        }
    }
    
    setLocalPose(currentLocalPose => {
        let finalPose = newPose;
        if (isSymmetryLocked) {
            const oppositeSide = side === 'left' ? 'right' : 'left';
            const oppositeKey = `${oppositeSide}${draggedPartKey.substring(draggedPartKey.indexOf('.'))}`;
            if (hierarchy[oppositeKey]) {
                const oppositeChainKeys = ikChainKeys.map(k => k.replace(side, oppositeSide));
                for (let i = 0; i < oppositeChainKeys.length; i++) {
                    const key = ikChainKeys[i];
                    const oppKey = oppositeChainKeys[i];
                    const parts = key.split('.');
                    const oppParts = oppKey.split('.');

                    if(parts.length === 2 && oppParts.length === 2) {
                        const angle = (newPose as any)[parts[0]][parts[1]];
                        (finalPose as any)[oppParts[0]][oppParts[1]] = -angle;
                    }
                }
            }
        }
        return finalPose;
    });
  };

  const handleGroundedIk = (pos: Point) => {
    const pinnedPoints = pinnedPointsRef.current;
    const initialPose = initialPoseRef.current;
    const initialMouse = initialMousePosRef.current;
    if (!pinnedPoints || !initialPose || !initialMouse) return;

    const mouseDelta = { x: pos.x - initialMouse.x, y: pos.y - initialMouse.y };
    
    let proposedPose = JSON.parse(JSON.stringify(initialPose));
    proposedPose.offset.x += mouseDelta.x;
    proposedPose.offset.y += mouseDelta.y;

    const proposedSkeleton = computeSkeleton(proposedPose);
    let totalCorrection = { x: 0, y: 0 };
    let correctionCount = 0;

    const calculateCorrection = (rootPos: Point | undefined, pinPos: Point | undefined, maxReach: number) => {
        if (rootPos && pinPos) {
            const dx = pinPos.x - rootPos.x;
            const dy = pinPos.y - rootPos.y;
            const dist = Math.hypot(dx, dy);

            if (dist > maxReach) {
                const overshoot = dist - maxReach;
                totalCorrection.x += (dx / dist) * overshoot;
                totalCorrection.y += (dy / dist) * overshoot;
                correctionCount++;
            }
        }
    };
    
    (['left', 'right'] as const).forEach(side => {
        if (pinnedPoints[`${side}.hand`]) {
            calculateCorrection(proposedSkeleton.joints[`${side}.shoulder`], pinnedPoints[`${side}.hand`], L_ARM + L_FOREARM);
        }
        if (pinnedPoints[`${side}.foot`]) {
            calculateCorrection(proposedSkeleton.joints[`${side}.hip`], pinnedPoints[`${side}.foot`], L_THIGH + L_SHIN);
        }
    });

    if (correctionCount > 0) {
        proposedPose.offset.x += totalCorrection.x / correctionCount;
        proposedPose.offset.y += totalCorrection.y / correctionCount;
    }
    
    const newPose = proposedPose;
    const finalSkeleton = computeSkeleton(newPose);

    (['left', 'right'] as const).forEach(side => {
        const shoulderPos = finalSkeleton.joints[`${side}.shoulder`];
        const handPinPos = pinnedPoints[`${side}.hand`];
        const elbowPos = finalSkeleton.joints[`${side}.elbow`];
        if (shoulderPos && handPinPos && elbowPos) {
            const armResult = solveIK(shoulderPos, handPinPos, L_ARM, L_FOREARM, elbowPos);
            if (armResult) {
                const torsoAngle = finalSkeleton.bones.find(b => b.key === 'torso')?.angle ?? 0;
                newPose[side].shoulder = armResult.angle1 - torsoAngle;
                newPose[side].elbow = armResult.angle2;
            }
        }

        const hipPos = finalSkeleton.joints[`${side}.hip`];
        const footPinPos = pinnedPoints[`${side}.foot`];
        const kneePos = finalSkeleton.joints[`${side}.knee`];
        if (hipPos && footPinPos && kneePos) {
            const legResult = solveIK(hipPos, footPinPos, L_THIGH, L_SHIN, kneePos);
            if (legResult) {
                const waistAngle = finalSkeleton.bones.find(b => b.key === 'waist')?.angle ?? 0;
                newPose[side].hip = legResult.angle1 - waistAngle;
                newPose[side].knee = legResult.angle2;
            }
        }
    });

    setLocalPose(newPose);
  };
  
  const handleFullBodyIk = (pos: Point) => {
    const driverKey = ikDriverKeyRef.current;
    const pinnedPoints = pinnedPointsRef.current;
    const initialPose = initialPoseRef.current;
    const initialMouse = initialMousePosRef.current;
    if (!driverKey || !pinnedPoints || !initialPose) return;

    const mouseDelta = { x: pos.x - initialMouse.x, y: pos.y - initialMouse.y };
    
    let proposedPose = JSON.parse(JSON.stringify(initialPose));
    proposedPose.offset.x += mouseDelta.x;
    proposedPose.offset.y += mouseDelta.y;

    const proposedSkeleton = computeSkeleton(proposedPose);
    let totalCorrection = { x: 0, y: 0 };
    let correctionCount = 0;

    const calculateCorrection = (rootPos: Point | undefined, pinPos: Point | undefined, maxReach: number) => {
        if (rootPos && pinPos) {
            const dx = pinPos.x - rootPos.x;
            const dy = pinPos.y - rootPos.y;
            const dist = Math.hypot(dx, dy);

            if (dist > maxReach) {
                const overshoot = dist - maxReach;
                totalCorrection.x += (dx / dist) * overshoot;
                totalCorrection.y += (dy / dist) * overshoot;
                correctionCount++;
            }
        }
    };

    (['left', 'right'] as const).forEach(side => {
        calculateCorrection(proposedSkeleton.joints[`${side}.shoulder`], pinnedPoints[`${side}.hand`], L_ARM + L_FOREARM);
        calculateCorrection(proposedSkeleton.joints[`${side}.hip`], pinnedPoints[`${side}.foot`], L_THIGH + L_SHIN);
    });

    if (correctionCount > 0) {
        proposedPose.offset.x += totalCorrection.x / correctionCount;
        proposedPose.offset.y += totalCorrection.y / correctionCount;
    }
    
    const newPose = proposedPose;
    const finalSkeleton = computeSkeleton(newPose);

    (['left', 'right'] as const).forEach(side => {
        const shoulderPos = finalSkeleton.joints[`${side}.shoulder`];
        const handPinPos = pinnedPoints[`${side}.hand`];
        const elbowPos = finalSkeleton.joints[`${side}.elbow`];
        if (shoulderPos && handPinPos && elbowPos) {
            const armResult = solveIK(shoulderPos, handPinPos, L_ARM, L_FOREARM, elbowPos);
            if (armResult) {
                const torsoAngle = finalSkeleton.bones.find(b => b.key === 'torso')?.angle ?? 0;
                newPose[side].shoulder = armResult.angle1 - torsoAngle;
                newPose[side].elbow = armResult.angle2;
            }
        }

        const hipPos = finalSkeleton.joints[`${side}.hip`];
        const footPinPos = pinnedPoints[`${side}.foot`];
        const kneePos = finalSkeleton.joints[`${side}.knee`];
        if (hipPos && footPinPos && kneePos) {
            const legResult = solveIK(hipPos, footPinPos, L_THIGH, L_SHIN, kneePos);
            if (legResult) {
                const waistAngle = finalSkeleton.bones.find(b => b.key === 'waist')?.angle ?? 0;
                newPose[side].hip = legResult.angle1 - waistAngle;
                newPose[side].knee = legResult.angle2;
            }
        }
    });

    if (driverKey !== 'head' && pinnedPoints.head) {
        const rootPos = finalSkeleton.joints['root'];
        const headPinPos = pinnedPoints.head;
        if (rootPos && headPinPos) {
            const torsoWorldAngle = Math.atan2(headPinPos.y - rootPos.y, headPinPos.x - rootPos.x) + Math.PI / 2;
            newPose.torso = torsoWorldAngle;
        }
    }

    setLocalPose(newPose);
  };

  const handleRotate = (skeleton: Skeleton, snappedPos: Point, useSnap: boolean) => {
    if (!draggedPartKey || !activePivot || !initialDragAngleInfo.current) return;
    const jointToRotate = controlledJointRef.current;
    if (!jointToRotate) return;
    
    const { mouseAngle: initialMouseAngle, localAngle: initialLocalAngle } = initialDragAngleInfo.current;
    
    const currentMouseAngle = Math.atan2(snappedPos.y - activePivot.y, snappedPos.x - activePivot.x);
    const angleDelta = currentMouseAngle - initialMouseAngle;

    let newLocalAngle = initialLocalAngle + angleDelta;
    
    if (useSnap) {
        newLocalAngle = Math.round(newLocalAngle / ANGLE_SNAP) * ANGLE_SNAP;
    }
    
    setLocalPose(p => {
        const newPose = JSON.parse(JSON.stringify(p));
        const parts = jointToRotate.split('.');
        if (parts.length === 2) {
            (newPose as any)[parts[0]][parts[1]] = newLocalAngle;
        } else {
            (newPose as any)[jointToRotate] = newLocalAngle;
        }
        
        if (isSymmetryLocked && parts.length === 2) {
            const [side, jointName] = parts as ['left' | 'right', string];
            const oppositeSide = side === 'left' ? 'right' : 'left';
            (newPose[oppositeSide] as any)[jointName] = -newLocalAngle;
        }

        return newPose;
    });
  };

  const handleCompensationRotate = (pos: Point) => {
    const controlledJoint = controlledJointRef.current;
    const initialPose = initialPoseRef.current;
    const activePivotPoint = activePivot;
    const pinnedPoints = pinnedPointsRef.current;
    if (!controlledJoint || !initialPose || !activePivotPoint || !pinnedPoints) return;
    const endEffectorKey = Object.keys(pinnedPoints)[0];
    const targetPos = pinnedPoints[endEffectorKey];
    if (!endEffectorKey || !targetPos) return;
    const currentMouseAngle = Math.atan2(pos.y - activePivotPoint.y, pos.x - activePivotPoint.x);
    let angleDiff = currentMouseAngle - lastMouseAngleRef.current;
    if (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
    else if (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
    angleDiff = Math.max(-MAX_ROTATION_SPEED, Math.min(MAX_ROTATION_SPEED, angleDiff));
    const rotationAccumulator = (initialDragAngleInfo.current?.localAngle || 0) + angleDiff;
    lastMouseAngleRef.current = currentMouseAngle;
    let tempPose = JSON.parse(JSON.stringify(initialPose));
    const parts = controlledJoint.split('.');
    let initialLocalAngle = 0;
    if (parts.length === 2) initialLocalAngle = (initialPose as any)[parts[0]][parts[1]];
    else initialLocalAngle = (initialPose as any)[controlledJoint];
    const newPrimaryLocalAngle = initialLocalAngle + rotationAccumulator;
    if (parts.length === 2) (tempPose as any)[parts[0]][parts[1]] = newPrimaryLocalAngle;
    else (tempPose as any)[controlledJoint] = newPrimaryLocalAngle;
    const tempSkeleton = computeSkeleton(tempPose);
    const side = controlledJoint.startsWith('left') ? 'left' : 'right' as 'left'|'right';
    const isArm = controlledJoint.includes('shoulder');
    const midKey = isArm ? `${side}.elbow` : `${side}.knee`;
    const midPos = tempSkeleton.joints[midKey];
    const currentEndPos = tempSkeleton.joints[endEffectorKey];
    if (!midPos || !currentEndPos) return;
    const vecCurrent = { x: currentEndPos.x - midPos.x, y: currentEndPos.y - midPos.y };
    const vecTarget = { x: targetPos.x - midPos.x, y: targetPos.y - midPos.y };
    const angleCurrent = Math.atan2(vecCurrent.y, vecCurrent.x);
    const angleTarget = Math.atan2(vecTarget.y, vecTarget.x);
    const angleCorrection = angleTarget - angleCurrent;
    const currentMidAngle = tempPose[side][isArm ? 'elbow' : 'knee'];
    const newMidAngle = currentMidAngle + angleCorrection;
    tempPose[side][isArm ? 'elbow' : 'knee'] = newMidAngle;
    setLocalPose(tempPose);
  };

  const handleAim = (pos: Point) => {
    const controlledJoint = controlledJointRef.current;
    if (!controlledJoint || !activePivot) return;
    const targetGridAngle = Math.atan2(pos.y - activePivot.y, pos.x - activePivot.y);
    const parentGlobalRotation = getParentWorldAngle(controlledJoint, localPose);
    if (parentGlobalRotation === null) return;
    
    // Correctly calculate the local angle by accounting for the parent's world rotation and the joint's own base angle.
    const baseAngle = BASE_ANGLES[controlledJoint as keyof typeof BASE_ANGLES] || 0;
    const finalLocalAngle = targetGridAngle - parentGlobalRotation - baseAngle;

    setLocalPose(p => {
        const newPose = JSON.parse(JSON.stringify(p));
        const parts = controlledJoint.split('.');
        if (parts.length === 2) {
            const [side, jointName] = parts as ['left' | 'right', string];
            (newPose[side] as any)[jointName] = finalLocalAngle;

            if (isSymmetryLocked) {
                const oppositeSide = side === 'left' ? 'right' : 'left';
                (newPose[oppositeSide] as any)[jointName] = -finalLocalAngle;
            }
        } else {
            (newPose as any)[controlledJoint] = finalLocalAngle;
        }
        return newPose;
    });
  };
  
  const handleMouseMove = (e: React.MouseEvent) => { 
    if (!draggedPartKey) return;

    const pos = getMousePos(e);
    const lastPos = lastMousePosForTokenRef.current;

    if (lastPos) {
      switch (dragModeRef.current) {
        case 'ik':
        case 'grounded_ik':
        case 'full_body_ik':
        case 'aim': {
          const dist = Math.hypot(pos.x - lastPos.x, pos.y - lastPos.y);
          const cost = Math.floor(dist);
          if (cost > 0) setPendingTokens(p => p + cost);
          break;
        }
        case 'rotate':
        case 'compensate_rotate': {
          if (activePivot) {
            const currentAngle = Math.atan2(pos.y - activePivot.y, pos.x - activePivot.y);
            const lastAngle = Math.atan2(lastPos.y - activePivot.y, lastPos.x - activePivot.y);
            let angleDiff = currentAngle - lastAngle;
            if (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
            else if (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
            const cost = Math.floor(Math.abs(angleDiff) * 30);
            if (cost > 0) setPendingTokens(p => p + cost);
          }
          break;
        }
      }
    }
    lastMousePosForTokenRef.current = pos;

    const skeleton = computeSkeleton(localPose);
    const snappedPos = { x: Math.round(pos.x / GRID_SNAP) * GRID_SNAP, y: Math.round(pos.y / GRID_SNAP) * GRID_SNAP };
    switch(dragModeRef.current) {
        case 'ik': handleIk(skeleton, snappedPos, e.altKey || e.metaKey); break;
        case 'grounded_ik': handleGroundedIk(pos); break;
        case 'full_body_ik': handleFullBodyIk(pos); break;
        case 'compensate_rotate': handleCompensationRotate(pos); break;
        case 'rotate': handleRotate(skeleton, snappedPos, e.ctrlKey); break;
        case 'aim': handleAim(pos); break;
    }

    const currentSkeleton = computeSkeleton(localPose);
    const com = calculateCenterOfMass(currentSkeleton);
    const lFoot = currentSkeleton.joints['left.foot'];
    const rFoot = currentSkeleton.joints['right.foot'];
    if (lFoot && rFoot) {
        const supportX = (lFoot.x + rFoot.x) / 2;
        const dx = supportX - com.x;
        setGhostPose({ ...localPose, offset: { x: localPose.offset.x + dx, y: localPose.offset.y } });
    }
  };

  const handleMouseUp = () => {
    if (dragModeRef.current) {
      setTotalTokens(t => t + pendingTokens);
      setPendingTokens(0);
      if (dragModeRef.current === 'rotate') {
        // Normalize the angle of the rotated joint upon release for a clean final pose.
        const finalPose = JSON.parse(JSON.stringify(localPose));
        const jointToNormalize = controlledJointRef.current;

        if (jointToNormalize) {
            const parts = jointToNormalize.split('.');
            if (parts.length === 2) {
                const [side, joint] = parts as ['left' | 'right', string];
                const angle = (finalPose[side] as any)[joint];
                (finalPose[side] as any)[joint] = normalizeAngle(angle);

                if (isSymmetryLocked) {
                    const oppositeSide = side === 'left' ? 'right' : 'left';
                    (finalPose[oppositeSide] as any)[joint] = -(finalPose[side] as any)[joint];
                }
            } else {
                const angle = (finalPose as any)[jointToNormalize];
                (finalPose as any)[jointToNormalize] = normalizeAngle(angle);
            }
        }
        onPoseCommit(finalPose);
      } else {
        // Other drag modes commit directly.
        onPoseCommit(localPose);
      }
    }
    setDraggedPartKey(null);
    setActivePivot(null);
    dragModeRef.current = null;
    controlledJointRef.current = null;
    initialPoseRef.current = null;
    setPinnedPoints(null);
    setGhostPose(null);
    pinnedPointsRef.current = null;
    ikDriverKeyRef.current = null;
    initialDragAngleInfo.current = null;
    lastMousePosForTokenRef.current = null;
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    if (isInteractionDisabled) return;
    const skeleton = computeSkeleton(localPose);
    const pos = getMousePos(e);
    let finalClickedKey: string | null = null;
    let minDistance = Infinity;
    const pinnableJoints = ['head', 'left.hand', 'right.hand', 'left.foot', 'right.foot'];
    // FIX: Removed a stray underscore character that was causing a syntax error.
    Object.entries(skeleton.joints).forEach(([key, jointPos]) => {
        if (!pinnableJoints.includes(key)) return;
        const dist = Math.hypot(pos.x - jointPos.x, pos.y - jointPos.y);
        if (dist < 15 && dist < minDistance) {
            minDistance = dist;
            finalClickedKey = key;
        }
    });
    if (finalClickedKey) {
        const key = finalClickedKey;
        setUserPins(prevPins => {
            const newPins = { ...prevPins };
            if (newPins[key]) delete newPins[key];
            else newPins[key] = skeleton.joints[key];
            return newPins;
        });
    }
  };

  return (
    <div ref={wrapperRef} className={`flex-1 flex items-center justify-center relative w-full h-full ${isInteractionDisabled ? 'cursor-default' : 'cursor-crosshair'}`} onMouseDown={handleMouseDown} onMouseMove={handleMouseMove} onMouseUp={handleMouseUp} onMouseLeave={handleMouseUp} onDoubleClick={handleDoubleClick}>
      <canvas 
        ref={canvasRef} 
        className="block shadow-2xl rounded-sm" 
        style={{ 
          boxShadow: '0 0 50px rgba(0,0,0,0.2)',
          transform: `scale(${scale})`,
          transformOrigin: 'center'
        }} 
        width={W} 
        height={H} 
      />
    </div>
  );
});