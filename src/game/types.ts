import * as THREE from 'three';

export type GraphicsPreset = 'LOW' | 'MEDIUM' | 'HIGH';
export type BroadcastCameraMode = 'BROADCAST' | 'TACTICAL_WIDE' | 'GOAL_CAM' | 'REPLAY';
export type MatchPhase = 'TITLE' | 'KICKOFF' | 'LIVE' | 'GOAL' | 'OUT' | 'PAUSED' | 'FULL_TIME';
export type FormationId = '4-3-3' | '4-4-2';

export interface TouchControlState {
  moveX: number; // -1..1 (right/left on pitch X)
  moveY: number; // -1..1 (up/down on screen -> -Z/+Z)
  sprint: boolean;
  jockey: boolean;
  chargingShot: boolean;
  shotCharge: number; // 0..1
  justPressedCross: boolean; // X: Ground Pass / Defensive Press
  justPressedTriangle: boolean; // △: Through Ball / GK Rush
  justPressedSquare: boolean; // □: Lofted Cross / Teammate Press
  justReleasedCircle: boolean; // ○: Shoot / Slide Tackle
  justPressedSwitch: boolean; // L1: Switch Player
}

export interface ControlSettings {
  joystickSensitivity: number; // 0.6 .. 1.5
  buttonScale: number; // 0.8 .. 1.3
  cameraHeight: number; // 13 .. 25
  cameraFov: number; // 28 .. 46
  formation: FormationId;
  homeKitColor: string;
  homeTextColor: string;
  awayKitColor: string;
  awayTextColor: string;
  showTacticalOverlay: boolean;
}

export interface TacticalPlayerDot {
  id: number;
  roleCode: string;
  xNorm: number; // 0..1 across pitch length
  zNorm: number; // 0..1 across pitch width
  vxNorm: number; // velocity X normalized
  vzNorm: number; // velocity Z normalized
  isActive: boolean;
  isGk: boolean;
}

export interface TacticalOverlayData {
  visible: boolean;
  activeFormation: FormationId;
  ballXNorm: number;
  ballZNorm: number;
  homePlayers: TacticalPlayerDot[];
  awayPlayers: TacticalPlayerDot[];
}

export interface MatchHudSnapshot {
  phase: MatchPhase;
  homeName: string;
  awayName: string;
  homeScore: number;
  awayScore: number;
  clockSeconds: number;
  half: 1 | 2;
  activePlayerName: string;
  activePlayerNumber: number;
  activeStamina: number;
  shotCharge: number;
  possessingTeam: 0 | 1 | -1;
  bannerText: string | null;
  offsideFlag: boolean;
  gkRushActive: boolean;
  cameraMode: BroadcastCameraMode;
  graphicsPreset: GraphicsPreset;
  fpsEstimate: number;
  replayAvailable: boolean;
  isReplaying: boolean;
  tactical: TacticalOverlayData;
}

export interface PlayerRigParts {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  shadowMesh: THREE.Mesh;
  activeRing: THREE.Mesh;
  passTargetRing: THREE.Mesh;
  glbRoot?: THREE.Object3D;
  mixer?: THREE.AnimationMixer;
  idleAction?: THREE.AnimationAction;
  runAction?: THREE.AnimationAction;
}

export interface PlayerAgent {
  id: number;
  team: 0 | 1;
  roleIndex: number; // 0 = GK, 1..10 = outfield
  roleCode: string;
  name: string;
  number: number;
  isGoalkeeper: boolean;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  facingYaw: number;
  stamina: number;
  kickCooldown: number;
  tackleTimer: number;
  diveSide: number; // -1, 0, 1 for GK dive animation
  gaitPhase: number;
  rig: PlayerRigParts;
}

export interface ReplayFrame {
  ballPos: [number, number, number];
  ballQuat: [number, number, number, number];
  players: Array<{
    x: number;
    y: number;
    z: number;
    yaw: number;
    gait: number;
  }>;
}
