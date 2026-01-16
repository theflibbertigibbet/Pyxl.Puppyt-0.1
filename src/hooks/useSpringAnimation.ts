
import { useState, useEffect, useRef } from 'react';
import type { PoseData, InterpolationMode } from '../core/types';
import { getShortestAngleDelta } from '../core/interpolation';

interface SpringAnimationOptions {
    from: PoseData;
    to: PoseData;
    isPlaying: boolean;
    mode?: InterpolationMode;
    stiffness?: number;
    damping?: number;
    onComplete?: () => void;
}

const updateSpring = (current: any, target: any, velocity: any, stiffness: number, damping: number, dt: number, path: string): { newPos: any, newVel: any } => {
    if (typeof current === 'number' && typeof target === 'number' && typeof velocity === 'number') {
        let force;
        if (path.startsWith('offset.')) {
            force = (target - current) * stiffness;
        } else {
            const delta = getShortestAngleDelta(current, target);
            force = delta * stiffness;
        }
        
        const dampingForce = -velocity * damping;
        const acceleration = force + dampingForce; // Assume mass = 1
        const newVel = velocity + acceleration * dt;
        const newPos = current + newVel * dt;
        
        return { newPos, newVel };
    }

    if (typeof current === 'object' && current !== null) {
        const newPos: { [key: string]: any } = {};
        const newVel: { [key: string]: any } = {};
        for (const key in current) {
            if (key in target && key in velocity) {
                const result = updateSpring(current[key], target[key], velocity[key], stiffness, damping, dt, `${path}${key}.`);
                newPos[key] = result.newPos;
                newVel[key] = result.newVel;
            }
        }
        return { newPos, newVel };
    }
    return { newPos: current, newVel: velocity };
};

const createZeroVelocity = (pose: any): any => {
    if (typeof pose === 'number') return 0;
    if (typeof pose === 'object' && pose !== null) {
        const vel: { [key: string]: any } = {};
        for (const key in pose) {
            vel[key] = createZeroVelocity(pose[key]);
        }
        return vel;
    }
    return 0;
};

const isSettled = (val: any, target: any, vel: any, posTol: number, velTol: number): boolean => {
    if (typeof val === 'number') {
        return Math.abs(val - target) < posTol && Math.abs(vel) < velTol;
    }
    if (typeof val === 'object' && val !== null) {
        return Object.keys(val).every(key => isSettled(val[key], target[key], vel[key], posTol, velTol));
    }
    return true;
};

export function useSpringAnimation({ from, to, isPlaying, mode = 'DIRECT', stiffness = 50, damping = 8, onComplete }: SpringAnimationOptions): PoseData {
    const [currentPose, setCurrentPose] = useState<PoseData>(from);
    const velocityRef = useRef<any>(createZeroVelocity(from));
    const animationFrameId = useRef<number | undefined>();
    const lastTimeRef = useRef<number | undefined>();
    const onCompleteRef = useRef(onComplete);
    onCompleteRef.current = onComplete;
    
    useEffect(() => {
        if (isPlaying) {
            setCurrentPose(from);
            velocityRef.current = createZeroVelocity(from);
            lastTimeRef.current = performance.now();
            
            const animate = (time: number) => {
                const dt = (time - (lastTimeRef.current ?? time)) / 1000;
                lastTimeRef.current = time;

                if (dt <= 0) {
                    animationFrameId.current = requestAnimationFrame(animate);
                    return;
                }

                let hasCompleted = false;

                setCurrentPose(prevPose => {
                    const { newPos, newVel } = updateSpring(prevPose, to, velocityRef.current, stiffness, damping, Math.min(dt, 1/30), '');
                    velocityRef.current = newVel;

                    if (isSettled(newPos, to, newVel, 0.01, 0.01)) {
                        hasCompleted = true;
                        return to;
                    }
                    
                    return newPos as PoseData;
                });
                
                if (hasCompleted) {
                    onCompleteRef.current?.();
                } else {
                    animationFrameId.current = requestAnimationFrame(animate);
                }
            };

            animationFrameId.current = requestAnimationFrame(animate);
        }

        return () => {
            if (animationFrameId.current) {
                cancelAnimationFrame(animationFrameId.current);
                animationFrameId.current = undefined;
            }
        };
    }, [from, to, isPlaying, stiffness, damping, mode]);

    return currentPose;
}