
import type { PoseData } from './core/types';
import { computeSkeleton, W, H } from './core/kinematics';

/**
 * Constrains a given pose so that its entire skeleton fits within the canvas boundaries.
 * It calculates the skeleton's bounding box and adjusts the pose's root offset accordingly.
 * @param pose - The input PoseData.
 * @returns A new PoseData object with the corrected offset.
 */
export const constrainPoseToBounds = (pose: PoseData): PoseData => {
    const skeleton = computeSkeleton(pose);
    if (skeleton.bones.length === 0) {
        return pose;
    }

    let minX = W, minY = H, maxX = 0, maxY = 0;
    
    skeleton.bones.forEach(b => {
        minX = Math.min(minX, b.start.x, b.end.x);
        maxX = Math.max(maxX, b.start.x, b.end.x);
        minY = Math.min(minY, b.start.y, b.end.y);
        maxY = Math.max(maxY, b.start.y, b.end.y);
    });

    const newOffset = { ...pose.offset };
    
    const padding = 20; // Add a small padding from the edge

    if (minX < padding) newOffset.x -= (minX - padding);
    if (maxX > W - padding) newOffset.x -= (maxX - (W - padding));
    if (minY < padding) newOffset.y -= (minY - padding);
    if (maxY > H - padding) newOffset.y -= (maxY - (H - padding));
    
    return { ...pose, offset: newOffset };
};

/**
 * Performs a deep equality check between two values.
 * @param a - The first value.
 * @param b - The second value.
 * @returns True if the values are deeply equal, false otherwise.
 */
export function deepEqual(a: any, b: any): boolean {
    if (a === b) return true;

    if (a && b && typeof a === 'object' && typeof b === 'object') {
        if (a.constructor !== b.constructor) return false;

        let length, i;
        if (Array.isArray(a)) {
            length = a.length;
            if (length !== b.length) return false;
            for (i = length; i-- > 0;)
                if (!deepEqual(a[i], b[i])) return false;
            return true;
        }
        
        const keys = Object.keys(a);
        length = keys.length;
        if (length !== Object.keys(b).length) return false;

        for (i = length; i-- > 0;) {
            const key = keys[i];
            if (!b.hasOwnProperty(key) || !deepEqual(a[key], b[key])) return false;
        }

        return true;
    }

    // true if both NaN, false otherwise
    return a !== a && b !== b;
}

/**
 * Recursively calculates the sum of absolute differences for all angle values between two poses.
 * @param a - The first pose or pose fragment.
 * @param b - The second pose or pose fragment.
 * @param path - The current recursive path (used to ignore offset).
 * @returns The total angular difference.
 */
function getPoseAngleDifferenceRecursive(a: any, b: any, path: string): number {
  let diff = 0;
  if (typeof a === 'number' && typeof b === 'number') {
    if (!path.includes('offset')) {
      return Math.abs(a - b);
    }
    return 0;
  }
  if (typeof a === 'object' && a !== null && b !== null) {
    for (const key in a) {
      if (key in b) {
        diff += getPoseAngleDifferenceRecursive(a[key], b[key], `${path}.${key}`);
      }
    }
  }
  return diff;
}

/**
 * Checks if two poses are similar by comparing the sum of their angle differences against a tolerance.
 * @param poseA - The first pose.
 * @param poseB - The second pose.
 * @param tolerance - The maximum allowed difference.
 * @returns True if the poses are considered similar.
 */
export function isPoseSimilar(poseA: PoseData, poseB: PoseData, tolerance: number = 0.5): boolean {
  return getPoseAngleDifferenceRecursive(poseA, poseB, '') < tolerance;
}
