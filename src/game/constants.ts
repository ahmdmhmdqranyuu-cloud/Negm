import { FormationId, GraphicsPreset } from './types.ts';

export const PITCH = {
  LENGTH: 104,
  WIDTH: 68,
  HALF_LENGTH: 52,
  HALF_WIDTH: 34,
  GOAL_WIDTH: 7.32,
  GOAL_HALF_WIDTH: 3.66,
  GOAL_HEIGHT: 2.44,
  GOAL_DEPTH: 2.3,
  PENALTY_AREA_LENGTH: 16.5,
  PENALTY_AREA_WIDTH: 40.3,
  SIX_YARD_LENGTH: 5.5,
  SIX_YARD_WIDTH: 18.32,
  CENTER_CIRCLE_RADIUS: 9.15,
  BALL_RADIUS: 0.145, // Slightly larger than 0.11m FIFA radius for crisp mobile broadcast readability
};

export const MATCH_DURATION_SECONDS = 180; // 3-minute fast showcase halves/match

export const TEAM_CONFIGS = [
  {
    name: 'NAJM FC',
    shortName: 'NAJ',
    jerseyHex: 0x0d7a5f,
    accentHex: 0xf5c43d,
    shortsHex: 0x093b30,
    gkJerseyHex: 0xf59e0b,
    cssColor: '#10b981',
  },
  {
    name: 'AL-SHAMS',
    shortName: 'SHM',
    jerseyHex: 0xc81e3a,
    accentHex: 0xf8fafc,
    shortsHex: 0xf1f5f9,
    gkJerseyHex: 0x3b82f6,
    cssColor: '#f43f5e',
  },
] as const;

export const ROLE_NAMES_HOME = [
  'K. Al-Harbi',
  'Y. Mansour',
  'T. Al-Dossari',
  'A. Sami',
  'M. Al-Qahtani',
  'F. Nasser',
  'O. Zayd',
  'S. Al-Ghamdi',
  'R. Kareem',
  'N. Al-Tariq',
  'H. Al-Sharif',
];

export const ROLE_NAMES_AWAY = [
  'B. Haddad',
  'L. Darwish',
  'K. Barakat',
  'M. Othman',
  'Z. Farid',
  'I. Khoury',
  'A. Mahfouz',
  'S. Nabil',
  'Y. Qasim',
  'D. Salem',
  'R. Jaber',
];

export const FORMATION_SHAPES: Record<FormationId, Array<{ code: string; nx: number; nz: number }>> = {
  '4-3-3': [
    { code: 'GK', nx: -0.95, nz: 0.0 },
    { code: 'LB', nx: -0.64, nz: -0.7 },
    { code: 'LCB', nx: -0.68, nz: -0.25 },
    { code: 'RCB', nx: -0.68, nz: 0.25 },
    { code: 'RB', nx: -0.64, nz: 0.7 },
    { code: 'LCM', nx: -0.34, nz: -0.46 },
    { code: 'CDM', nx: -0.42, nz: 0.0 },
    { code: 'RCM', nx: -0.34, nz: 0.46 },
    { code: 'LW', nx: -0.09, nz: -0.66 },
    { code: 'ST', nx: -0.04, nz: 0.0 },
    { code: 'RW', nx: -0.09, nz: 0.66 },
  ],
  '4-4-2': [
    { code: 'GK', nx: -0.95, nz: 0.0 },
    { code: 'LB', nx: -0.65, nz: -0.7 },
    { code: 'LCB', nx: -0.69, nz: -0.25 },
    { code: 'RCB', nx: -0.69, nz: 0.25 },
    { code: 'RB', nx: -0.65, nz: 0.7 },
    { code: 'LM', nx: -0.32, nz: -0.68 },
    { code: 'LCM', nx: -0.37, nz: -0.22 },
    { code: 'RCM', nx: -0.37, nz: 0.22 },
    { code: 'RM', nx: -0.32, nz: 0.68 },
    { code: 'LST', nx: -0.06, nz: -0.25 },
    { code: 'RST', nx: -0.06, nz: 0.25 },
  ],
};

export const QUALITY_SETTINGS: Record<
  GraphicsPreset,
  {
    pixelRatioCap: number;
    shadowMapSize: number;
    shadowsEnabled: boolean;
    crowdVisibleRatio: number;
    label: string;
  }
> = {
  LOW: {
    pixelRatioCap: 1.0,
    shadowMapSize: 512,
    shadowsEnabled: false,
    crowdVisibleRatio: 0.35,
    label: 'LOW · 30 FPS ENTRY',
  },
  MEDIUM: {
    pixelRatioCap: 1.5,
    shadowMapSize: 1024,
    shadowsEnabled: true,
    crowdVisibleRatio: 0.7,
    label: 'MEDIUM · BALANCED',
  },
  HIGH: {
    pixelRatioCap: 2.0,
    shadowMapSize: 2048,
    shadowsEnabled: true,
    crowdVisibleRatio: 1.0,
    label: 'HIGH · 60 FPS',
  },
};
