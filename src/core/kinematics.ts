
import type { PoseData, Point, BoneSegment, Skeleton } from './types';

// --- Constants ---
export const W = 800;
export const H = 800;

// --- 8-Head Proportions based on a single HEAD_SIZE unit ---
const HEAD_SIZE_UNIT = 105;
const TRUNK_HEIGHT = HEAD_SIZE_UNIT * 3;
const LIMB_LENGTH = HEAD_SIZE_UNIT * 2;

export const HEAD_SIZE = HEAD_SIZE_UNIT * 0.8; // Visual size of the head shape

// Adjusted proportions to match target image
export const TORSO_HEIGHT = 150; 
export const WAIST_HEIGHT = 75;
const NECK_LENGTH = 0; // Neck is visually integrated but exists in hierarchy

// Limb length constants, derived from the base proportions
export const L_ARM = LIMB_LENGTH / 2;     // 105px
export const L_FOREARM = LIMB_LENGTH / 2;   // 105px
export const L_HAND = HEAD_SIZE_UNIT * 0.4;   // 42px
export const L_THIGH = 125;   
export const L_SHIN = 125;
export const L_FOOT = HEAD_SIZE_UNIT * 0.4;   // 42px

// Mass distribution based on material spec for improved weight distribution.
export const PART_MASSES: { [key: string]: number } = {
    'root': 4.0, 'torso': 4.0, 'left.hip': 4.0, 'right.hip': 4.0, 'left.shoulder': 4.0, 'right.shoulder': 4.0,
    'waist': 2.0, 'head': 2.0, 'neck': 2.0,
    'default': 0.5, // End Effectors
};

// --- Hierarchy Definition ---
export const hierarchy: { [key: string]: { parent: string | null; children: string[] } } = {
  'root': { parent: null, children: ['torso', 'waist'] },
  'torso': { parent: 'root', children: ['head', 'left.shoulder', 'right.shoulder'] },
  'waist': { parent: 'root', children: ['left.hip', 'right.hip'] },
  'head': { parent: 'torso', children: [] },
  'left.shoulder': { parent: 'torso', children: ['left.elbow'] },
  'left.elbow': { parent: 'left.shoulder', children: ['left.hand'] },
  'left.hand': { parent: 'left.elbow', children: [] },
  'right.shoulder': { parent: 'torso', children: ['right.elbow'] },
  'right.elbow': { parent: 'right.shoulder', children: ['right.hand'] },
  'right.hand': { parent: 'right.elbow', children: [] },
  'left.hip': { parent: 'waist', children: ['left.knee'] },
  'left.knee': { parent: 'left.hip', children: ['left.foot'] },
  'left.foot': { parent: 'left.knee', children: [] },
  'right.hip': { parent: 'waist', children: ['right.knee'] },
  'right.knee': { parent: 'right.hip', children: ['right.foot'] },
  'right.foot': { parent: 'right.knee', children: [] }
};

/**
 * Defines the base rotation for each part to achieve the T-Pose when all
 * pose data angles are zero. This establishes a "True Zero" identity for the rig,
 * unifying the joint origins for kinematics, IK, and physics.
 */
export const BASE_ANGLES: { [key: string]: number } = {
  // Core Body
  'torso': -Math.PI / 2,         // Points straight up from root
  'waist': Math.PI / 2,          // Points straight down from root
  'head': 0,                     // Aligns with torso
  // Left Arm (from T-Pose)
  'left.shoulder': -Math.PI / 2, // Extends left from torso
  'left.elbow': 0,               // Aligns with shoulder
  'left.hand': 0,                // Aligns with elbow
  // Right Arm (from T-Pose)
  'right.shoulder': Math.PI / 2, // Extends right from torso
  'right.elbow': 0,              // Aligns with shoulder
  'right.hand': 0,               // Aligns with elbow
  // Left Leg (from T-Pose)
  'left.hip': 0,                 // Extends down from waist
  'left.knee': 0,                // Aligns with hip
  'left.foot': 0,                // Aligns with knee
  // Right Leg (from T-Pose)
  'right.hip': 0,                // Extends down from waist
  'right.knee': 0,               // Aligns with hip
  'right.foot': 0,               // Aligns with knee
};


// --- Joint Constraints (currently unused, allowing free rotation) ---
export const jointConstraints: { [key: string]: { min: number; max: number } } = {};
export function clampAngle(angle: number, min: number, max: number): number {
  let normAngle = angle;
  while (normAngle > Math.PI) normAngle -= 2 * Math.PI;
  while (normAngle < -Math.PI) normAngle += 2 * Math.PI;
  return Math.max(min, Math.min(max, normAngle));
}

/**
 * The default pose, where all joint angles are 0.
 * This state corresponds to the "True Zero" T-Pose identity.
 */
export const T_POSE: PoseData = {
  offset: { x: 0, y: 0 },
  torso: 0,
  waist: 0,
  head: 0,
  left: { 
    shoulder: 0, 
    elbow: 0, 
    hand: 0, 
    hip: 0, 
    knee: 0, 
    foot: 0 
  },
  right: { 
    shoulder: 0, 
    elbow: 0, 
    hand: 0, 
    hip: 0, 
    knee: 0, 
    foot: 0 
  }
};

/**
 * Generates a symmetrical, stable "shield" or "guard" pose.
 * @returns A new, pre-defined PoseData object.
 */
export function createShieldPose(): PoseData {
  return {
    offset: { x: 0, y: 20 },
    torso: 0,
    waist: 0,
    head: 0,
    left: {
      shoulder: -Math.PI / 4,
      elbow: Math.PI / 2,
      hand: 0,
      hip: -Math.PI / 16,
      knee: Math.PI / 8,
      foot: 0,
    },
    right: {
      shoulder: Math.PI / 4,
      elbow: -Math.PI / 2,
      hand: 0,
      hip: Math.PI / 16,
      knee: Math.PI / 8,
      foot: 0,
    },
  };
}

/**
 * Generates the mathematically ideal "imploded" pose.
 * This is a deterministic function that always returns the same tight, geometric, and symmetrical shape.
 * @returns A new, compact PoseData object.
 */
export function createImplodedPose(): PoseData {
  return {
    offset: { x: 0, y: 0 },
    torso: 0.8,
    waist: -0.8,
    head: 0.5,
    left: {
      shoulder: Math.PI / 2,
      elbow: Math.PI,
      hand: 0,
      hip: Math.PI / 4,
      knee: Math.PI / 8,
      foot: 0,
    },
    right: {
      shoulder: -Math.PI / 2,
      elbow: -Math.PI,
      hand: 0,
      hip: -Math.PI / 4,
      knee: -Math.PI / 8,
      foot: 0,
    },
  };
}


const getEndPoint = (start: Point, angle: number, length: number): Point => ({
  x: start.x + Math.cos(angle) * length,
  y: start.y + Math.sin(angle) * length
});

export function computeSkeleton(pose: PoseData): Skeleton {
    const jointCache: { [key: string]: Point } = {};
    const boneCache: BoneSegment[] = [];
    const worldAngles: { [key: string]: number } = { root: 0 }; 

    const rootPos = { x: W / 2 + pose.offset.x, y: H / 2 + pose.offset.y };

    const storeJoint = (key: string, p: Point) => jointCache[key] = p;
    const storeBone = (key: string, start: Point, end: Point, width: number, angle: number) => {
        boneCache.push({ key, start, end, width, angle, shape: 'custom' });
    };

    // --- Tier 1: Core Body attached to Root ---
    jointCache['root'] = rootPos;

    // Torso
    worldAngles['torso'] = (BASE_ANGLES['torso'] || 0) + pose.torso;
    const neckPos = getEndPoint(rootPos, worldAngles['torso'], TORSO_HEIGHT);
    storeJoint('torso', neckPos);
    storeBone('torso', rootPos, neckPos, 100, worldAngles['torso']);

    // Waist
    worldAngles['waist'] = (BASE_ANGLES['waist'] || 0) + pose.waist;
    const hipBasePos = getEndPoint(rootPos, worldAngles['waist'], WAIST_HEIGHT);
    storeJoint('waist', hipBasePos);
    storeBone('waist', rootPos, hipBasePos, 60, worldAngles['waist']);

    // --- Tier 2: Head and Shoulders attached to Torso ---
    const headParentAngle = worldAngles['torso'];
    worldAngles['head'] = headParentAngle + (BASE_ANGLES['head'] || 0) + pose.head;
    const headVisualEnd = getEndPoint(neckPos, worldAngles['head'], 1);
    const headPhysicsCenter = getEndPoint(neckPos, worldAngles['head'], HEAD_SIZE / 2.5);
    storeBone('head', neckPos, headVisualEnd, HEAD_SIZE, worldAngles['head']);
    storeJoint('head', headPhysicsCenter);

    (['left', 'right'] as const).forEach(side => {
        const shoulderWidth = 48;
        const perpTorsoAngle = worldAngles['torso'] + Math.PI / 2;
        const shoulderXOffset = side === 'right' ? shoulderWidth : -shoulderWidth;
        const shoulderPos = getEndPoint(neckPos, perpTorsoAngle, shoulderXOffset);
        const shoulderKey = `${side}.shoulder`;
        storeJoint(shoulderKey, shoulderPos);

        worldAngles[shoulderKey] = worldAngles['torso'] + (BASE_ANGLES[shoulderKey] || 0) + pose[side].shoulder;
        const elbowPos = getEndPoint(shoulderPos, worldAngles[shoulderKey], L_ARM);
        storeBone(shoulderKey, shoulderPos, elbowPos, 36, worldAngles[shoulderKey]);

        const elbowKey = `${side}.elbow`;
        storeJoint(elbowKey, elbowPos);
        worldAngles[elbowKey] = worldAngles[shoulderKey] + (BASE_ANGLES[elbowKey] || 0) + pose[side].elbow;
        const handPos = getEndPoint(elbowPos, worldAngles[elbowKey], L_FOREARM);
        storeBone(elbowKey, elbowPos, handPos, 28, worldAngles[elbowKey]);

        const handKey = `${side}.hand`;
        storeJoint(handKey, handPos);
        worldAngles[handKey] = worldAngles[elbowKey] + (BASE_ANGLES[handKey] || 0) + pose[side].hand;
        const handEnd = getEndPoint(handPos, worldAngles[handKey], L_HAND);
        storeBone(handKey, handPos, handEnd, 16, worldAngles[handKey]);
    });

    // --- Tier 3: Legs attached to Waist ---
    (['left', 'right'] as const).forEach(side => {
        const hipWidth = 29;
        const perpWaistAngle = worldAngles['waist'] - Math.PI / 2;
        const hipXOffset = side === 'right' ? hipWidth : -hipWidth;
        const hipPos = getEndPoint(hipBasePos, perpWaistAngle, hipXOffset);
        const hipKey = `${side}.hip`;
        storeJoint(hipKey, hipPos);

        worldAngles[hipKey] = worldAngles['waist'] + (BASE_ANGLES[hipKey] || 0) + pose[side].hip;
        const kneePos = getEndPoint(hipPos, worldAngles[hipKey], L_THIGH);
        storeBone(hipKey, hipPos, kneePos, 44, worldAngles[hipKey]);
        
        const kneeKey = `${side}.knee`;
        storeJoint(kneeKey, kneePos);
        worldAngles[kneeKey] = worldAngles[hipKey] + (BASE_ANGLES[kneeKey] || 0) + pose[side].knee;
        const footPos = getEndPoint(kneePos, worldAngles[kneeKey], L_SHIN);
        storeBone(kneeKey, kneePos, footPos, 32, worldAngles[kneeKey]);

        const footKey = `${side}.foot`;
        storeJoint(footKey, footPos);
        worldAngles[footKey] = worldAngles[kneeKey] + (BASE_ANGLES[footKey] || 0) + pose[side].foot;
        const footEnd = getEndPoint(footPos, worldAngles[footKey], L_FOOT);
        storeBone(footKey, footPos, footEnd, 18, worldAngles[footKey]);
    });

    return { joints: jointCache, bones: boneCache };
}

export function calculateCenterOfMass(skeleton: Skeleton): Point {
    let totalMass = 0;
    let weightedSum = { x: 0, y: 0 };
    Object.entries(skeleton.joints).forEach(([key, point]) => {
        const mass = PART_MASSES[key] ?? PART_MASSES['default'];
        totalMass += mass;
        weightedSum.x += point.x * mass;
        weightedSum.y += point.y * mass;
    });

    if (totalMass === 0) return { x: W / 2, y: H / 2 }; // Fallback
    return { x: weightedSum.x / totalMass, y: weightedSum.y / totalMass };
}

// --- Inverse Kinematics (IK) & Helpers ---
export const getParentWorldAngle = (key: string, pose: PoseData): number | null => {
    const parentKey = hierarchy[key]?.parent;
    if (!parentKey) return 0;
    
    const skeleton = computeSkeleton(pose);
    const parentBone = skeleton.bones.find(b => b.key === parentKey);
    return parentBone?.angle ?? 0;
}

export const solveIK = (rootPos: Point, targetPos: Point, l1: number, l2: number, currentMidPos: Point): { angle1: number, angle2: number } | null => {
    let dx = targetPos.x - rootPos.x;
    let dy = targetPos.y - rootPos.y;
    let dist = Math.hypot(dx, dy);

    // Cannot determine a direction if target is at the root.
    if (dist < 0.1) return null;

    // Determine the bend direction from the current pose by checking which side of the
    // root-to-target line the middle joint (e.g., elbow) is on. This is done using
    // the sign of the 2D cross-product, which preserves the limb's current bend.
    const crossProduct = dx * (currentMidPos.y - rootPos.y) - dy * (currentMidPos.x - rootPos.x);
    const bendDirection = Math.sign(crossProduct) || 1; // Default to 1 if perfectly aligned

    const maxReach = l1 + l2;
    // Clamp distance to be just within reach to avoid floating point errors with acos
    if (dist > maxReach) {
        dist = maxReach - 0.001;
        const scale = dist / Math.hypot(dx, dy);
        dx *= scale;
        dy *= scale;
    }
    
    const distSq = dist * dist;

    // Law of Cosines to find the angle at the elbow/knee joint (angle opposite side `dist`)
    const cosAngle2 = (l1 * l1 + l2 * l2 - distSq) / (2 * l1 * l2);
    const angle2_raw = Math.acos(Math.max(-1, Math.min(1, cosAngle2)));
    
    // Law of Cosines to find the angle at the root joint (angle opposite side `l2`)
    const cosAngle1_part = (distSq + l1 * l1 - l2 * l2) / (2 * dist * l1);
    const angle1_part = Math.acos(Math.max(-1, Math.min(1, cosAngle1_part)));

    const targetAngle = Math.atan2(dy, dx);
    
    // The final world angle for the first bone, adjusted by the bend direction
    const angle1 = targetAngle - (bendDirection * angle1_part);
    
    // The local angle for the second bone. `(PI - angle2_raw)` is the turn angle at the joint.
    const angle2 = bendDirection * (Math.PI - angle2_raw);

    return { angle1, angle2 };
};