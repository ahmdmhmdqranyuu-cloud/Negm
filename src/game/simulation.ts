import * as THREE from 'three';
import {
  FORMATION_SHAPES,
  MATCH_DURATION_SECONDS,
  PITCH,
  ROLE_NAMES_AWAY,
  ROLE_NAMES_HOME,
  TEAM_CONFIGS,
} from './constants.ts';
import { StadiumAudioSynth } from './audio.ts';
import { LoadedGlbPlayerTemplate } from './glbPipeline.ts';
import { createMatchBallVisual, MatchBallVisual, PlayerAssetFactory } from './models.ts';
import {
  BroadcastCameraMode,
  ControlSettings,
  GraphicsPreset,
  MatchHudSnapshot,
  MatchPhase,
  PlayerAgent,
  ReplayFrame,
  TacticalOverlayData,
  TacticalPlayerDot,
  TouchControlState,
} from './types.ts';

// Pre-allocated scratch math helpers (Zero GC in update loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _rollAxis = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _camTarget = new THREE.Vector3();
const _camDesiredPos = new THREE.Vector3();

const REPLAY_MAX_FRAMES = 135; // ~4.5 seconds at 30Hz capture

export class FootballMatchEngine {
  readonly root = new THREE.Group();
  private assetFactory = new PlayerAssetFactory();
  private ballVisual: MatchBallVisual;
  private players: PlayerAgent[] = [];

  private ballPos = new THREE.Vector3(0, PITCH.BALL_RADIUS, 0);
  private ballVel = new THREE.Vector3(0, 0, 0);
  private ballSpin = new THREE.Vector3(0, 0, 0);
  private ballOwner: PlayerAgent | null = null;
  private lastTouchTeam: 0 | 1 | -1 = -1;
  private lastTouchPlayer: PlayerAgent | null = null;
  private looseBallTimer = 0;

  private phase: MatchPhase = 'TITLE';
  private homeScore = 0;
  private awayScore = 0;
  private clockSeconds = 0;
  private phaseTimer = 0;
  private bannerText: string | null = null;
  private offsideFlag = false;
  private offsideTimer = 0;
  private excitement = 0;

  private activeHomeIndex = 9; // Default striker
  private gkRushActive = false;
  private secondaryPressActive = false;
  private aiDecisionTimer = 0;
  private aiDribbleAngle = 0;

  private cameraMode: BroadcastCameraMode = 'BROADCAST';
  private smoothedCamFocus = new THREE.Vector3(0, 0, 0);
  private goalScorerPos = new THREE.Vector3(0, 0, 0);
  private cameraShake = 0;

  private replayBuffer: ReplayFrame[] = [];
  private replaySampleAccum = 0;
  private isReplaying = false;
  private replayCursor = 0;

  private settings: ControlSettings = {
    joystickSensitivity: 1.0,
    buttonScale: 1.0,
    cameraHeight: 18.5,
    cameraFov: 36,
    formation: '4-3-3',
    homeKitColor: '#0d7a5f',
    homeTextColor: '#fef08a',
    awayKitColor: '#c81e3a',
    awayTextColor: '#f8fafc',
    showTacticalOverlay: true,
  };
  private graphicsPreset: GraphicsPreset = 'MEDIUM';
  private fpsEstimate = 60;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private lastStepDt = 0.016;

  private audio: StadiumAudioSynth;

  constructor(audio: StadiumAudioSynth) {
    this.audio = audio;
    this.ballVisual = createMatchBallVisual();
    this.root.add(this.ballVisual.group);
    this.spawn22Players();
    this.resetPositionsForKickoff(0);
  }

  get currentExcitement(): number {
    return this.excitement;
  }

  get currentPhase(): MatchPhase {
    return this.phase;
  }

  get controlSettings(): ControlSettings {
    return this.settings;
  }

  updateSettings(partial: Partial<ControlSettings>) {
    Object.assign(this.settings, partial);
  }

  setTeamKitColor(team: 0 | 1, cssHex: string) {
    if (team === 0) this.settings.homeKitColor = cssHex;
    else this.settings.awayKitColor = cssHex;
    this.assetFactory.updateTeamKitColor(team, cssHex);
  }

  applyPlayerGlbTemplate(template: LoadedGlbPlayerTemplate) {
    for (const p of this.players) {
      const customHex = p.team === 0 ? this.settings.homeKitColor : this.settings.awayKitColor;
      this.assetFactory.attachGlbTemplateToRig(p.rig, template, p.team, customHex);
    }
  }

  applyBallGlb(glbBall: THREE.Object3D) {
    this.ballVisual.replaceWithGlb(glbBall);
  }

  getSamplePlayerObject(): THREE.Object3D {
    return this.players[9].rig.root;
  }

  setGraphicsPreset(preset: GraphicsPreset) {
    this.graphicsPreset = preset;
  }

  setCameraMode(mode: BroadcastCameraMode) {
    if (mode === 'REPLAY') {
      this.startInstantReplay();
      return;
    }
    this.isReplaying = false;
    this.cameraMode = mode;
  }

  private spawn22Players() {
    let id = 0;
    for (const team of [0, 1] as const) {
      const names = team === 0 ? ROLE_NAMES_HOME : ROLE_NAMES_AWAY;
      const shape = FORMATION_SHAPES[this.settings.formation];
      for (let i = 0; i < 11; i++) {
        const slot = shape[i];
        const isGk = i === 0;
        const number = isGk ? 1 : i + 1;
        const rig = this.assetFactory.createPlayerRig(team, number, isGk, id + 3);
        this.root.add(rig.root);

        this.players.push({
          id: id++,
          team,
          roleIndex: i,
          roleCode: slot.code,
          name: names[i],
          number,
          isGoalkeeper: isGk,
          position: new THREE.Vector3(),
          velocity: new THREE.Vector3(),
          facingYaw: team === 0 ? Math.PI / 2 : -Math.PI / 2,
          stamina: 1,
          kickCooldown: 0,
          tackleTimer: 0,
          diveSide: 0,
          gaitPhase: Math.random() * Math.PI * 2,
          rig,
        });
      }
    }
  }

  startNewMatch() {
    this.audio.unlock();
    this.homeScore = 0;
    this.awayScore = 0;
    this.clockSeconds = 0;
    this.replayBuffer = [];
    this.isReplaying = false;
    this.cameraMode = 'BROADCAST';
    this.offsideFlag = false;
    this.resetPositionsForKickoff(0);
    this.phase = 'KICKOFF';
    this.phaseTimer = 1.05;
    this.bannerText = 'KICK OFF';
    this.audio.playWhistle('kickoff');
  }

  togglePause() {
    if (this.phase === 'LIVE') {
      this.phase = 'PAUSED';
      this.bannerText = 'MATCH PAUSED';
    } else if (this.phase === 'PAUSED') {
      this.phase = 'LIVE';
      this.bannerText = null;
    }
  }

  startInstantReplay() {
    if (this.replayBuffer.length < 10) return;
    this.isReplaying = true;
    this.replayCursor = 0;
    this.cameraMode = 'REPLAY';
    this.bannerText = 'BROADCAST REPLAY';
  }

  stopInstantReplay() {
    if (!this.isReplaying) return;
    this.isReplaying = false;
    this.cameraMode = 'BROADCAST';
    this.bannerText = null;
    this.syncVisualsFromState();
  }

  private resetPositionsForKickoff(kickoffTeam: 0 | 1) {
    this.ballPos.set(0, PITCH.BALL_RADIUS, 0);
    this.ballVel.set(0, 0, 0);
    this.ballSpin.set(0, 0, 0);
    this.ballOwner = null;
    this.looseBallTimer = 0;

    const shape = FORMATION_SHAPES[this.settings.formation];
    for (const p of this.players) {
      const slot = shape[p.roleIndex];
      const dir = p.team === 0 ? 1 : -1;
      // Keep kickoff players inside their own half
      let x = slot.nx * PITCH.HALF_LENGTH * 0.86 * dir;
      let z = slot.nz * PITCH.HALF_WIDTH * 0.86 * dir;
      if (p.roleIndex === 9 && p.team === kickoffTeam) {
        x = -0.7 * dir;
        z = 0;
      }
      p.position.set(x, 0, z);
      p.velocity.set(0, 0, 0);
      p.facingYaw = p.team === 0 ? Math.PI / 2 : -Math.PI / 2;
      p.kickCooldown = 0;
      p.tackleTimer = 0;
      p.diveSide = 0;
      p.stamina = Math.max(0.75, p.stamina);
    }

    this.activeHomeIndex = 9;
    this.syncVisualsFromState();
  }

  step(
    rawDt: number,
    elapsed: number,
    input: TouchControlState,
    camera: THREE.PerspectiveCamera
  ) {
    const dt = Math.min(rawDt, 0.05);
    this.lastStepDt = dt;

    this.fpsAccum += rawDt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.5) {
      this.fpsEstimate = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    this.excitement = Math.max(0, this.excitement - dt * 0.35);
    this.cameraShake = Math.max(0, this.cameraShake - dt * 2.4);
    if (this.offsideTimer > 0) {
      this.offsideTimer -= dt;
      if (this.offsideTimer <= 0) this.offsideFlag = false;
    }

    if (this.isReplaying) {
      this.stepReplayPlayback(dt, camera);
      return;
    }

    if (this.phase === 'TITLE') {
      // Live stadium broadcast scrimmage behind Title Screen
      this.stepMatchLive(dt, {
        moveX: 0,
        moveY: 0,
        sprint: false,
        jockey: false,
        chargingShot: false,
        shotCharge: 0,
        justPressedCross: false,
        justPressedTriangle: false,
        justPressedSquare: false,
        justReleasedCircle: false,
        justPressedSwitch: false,
      }, true);
      this.updateTitleCamera(elapsed, camera);
      return;
    }

    if (this.phase === 'PAUSED') {
      this.updateBroadcastCamera(dt, camera);
      return;
    }

    if (this.phase === 'KICKOFF' || this.phase === 'OUT') {
      this.phaseTimer -= dt;
      this.syncVisualsFromState();
      this.updateBroadcastCamera(dt, camera);
      if (this.phaseTimer <= 0) {
        this.phase = 'LIVE';
        this.bannerText = null;
      }
      return;
    }

    if (this.phase === 'GOAL') {
      this.phaseTimer -= dt;
      // Celebratory jog for players
      for (const p of this.players) {
        if (p.team === this.lastTouchTeam && !p.isGoalkeeper) {
          p.gaitPhase += dt * 11;
          p.rig.leftArmPivot.rotation.x = -2.4;
          p.rig.rightArmPivot.rotation.x = -2.4;
        }
      }
      this.stepBallPhysics(dt, false);
      this.syncVisualsFromState();
      this.updateBroadcastCamera(dt, camera);
      if (this.phaseTimer <= 0) {
        const concedeTeam: 0 | 1 = this.lastTouchTeam === 0 ? 1 : 0;
        this.cameraMode = 'BROADCAST';
        this.resetPositionsForKickoff(concedeTeam);
        this.phase = 'KICKOFF';
        this.phaseTimer = 0.9;
        this.bannerText = 'KICK OFF';
        this.audio.playWhistle('kickoff');
      }
      return;
    }

    if (this.phase === 'FULL_TIME') {
      this.updateBroadcastCamera(dt, camera);
      return;
    }

    // LIVE MATCH
    this.clockSeconds += dt;
    if (this.clockSeconds >= MATCH_DURATION_SECONDS) {
      this.clockSeconds = MATCH_DURATION_SECONDS;
      this.phase = 'FULL_TIME';
      this.bannerText =
        this.homeScore > this.awayScore
          ? 'FULL TIME · NAJM FC WIN!'
          : this.homeScore < this.awayScore
            ? 'FULL TIME · AL-SHAMS WIN'
            : 'FULL TIME · DRAW';
      this.audio.playWhistle('goal');
      return;
    }

    this.stepMatchLive(dt, input, false);
    this.recordReplayFrame(dt);
    this.updateBroadcastCamera(dt, camera);
  }

  private stepMatchLive(dt: number, input: TouchControlState, demoAutoPlay: boolean) {
    // Cooldowns
    this.looseBallTimer += dt;
    for (const p of this.players) {
      if (p.kickCooldown > 0) p.kickCooldown = Math.max(0, p.kickCooldown - dt);
      if (p.tackleTimer > 0) p.tackleTimer = Math.max(0, p.tackleTimer - dt);
      if (p.diveSide !== 0 && p.tackleTimer <= 0) p.diveSide = 0;
    }

    const activeHome = this.players[this.activeHomeIndex];
    const homeHasBall = this.ballOwner?.team === 0;
    const awayHasBall = this.ballOwner?.team === 1;

    // L1: Switch active Home player
    if (!demoAutoPlay && input.justPressedSwitch && !homeHasBall) {
      this.switchToBestDefender();
    }

    // Auto-switch if a Home teammate picks up the ball
    if (this.ballOwner && this.ballOwner.team === 0 && !this.ballOwner.isGoalkeeper) {
      this.activeHomeIndex = this.ballOwner.roleIndex;
    }

    // Triangle while defending: Goalkeeper Rush
    this.gkRushActive = !demoAutoPlay && !homeHasBall && input.justPressedTriangle;
    // Square while defending: Secondary Teammate Press
    this.secondaryPressActive = !demoAutoPlay && !homeHasBall && input.justPressedSquare;

    // Update Human-Controlled Player (when not in Title demo mode)
    if (!demoAutoPlay) {
      this.stepHumanPlayer(this.players[this.activeHomeIndex], input, dt, homeHasBall);
    }

    // Update AI Players (All 11 Away + 10/11 Home)
    this.stepTeamAI(0, dt, homeHasBall, demoAutoPlay);
    this.stepTeamAI(1, dt, awayHasBall, true);

    // Ball possession tether or free-flight physics
    if (this.ballOwner) {
      const owner = this.ballOwner;
      const forwardX = Math.sin(owner.facingYaw);
      const forwardZ = Math.cos(owner.facingYaw);
      const dribbleDist = 0.62 + Math.sin(owner.gaitPhase * 2) * 0.08;
      this.ballPos.set(
        owner.position.x + forwardX * dribbleDist,
        PITCH.BALL_RADIUS,
        owner.position.z + forwardZ * dribbleDist
      );
      this.ballVel.copy(owner.velocity);
      this.ballSpin.set(0, 0, 0);
      this.looseBallTimer = 0;
    } else {
      this.stepBallPhysics(dt, !demoAutoPlay);
      this.checkBallPickup();
    }

    // Update pass target ring preview
    const passTarget = !demoAutoPlay && homeHasBall ? this.findBestPassTarget(activeHome, input, false) : null;
    for (const p of this.players) {
      p.rig.activeRing.visible = !demoAutoPlay && p.team === 0 && p.roleIndex === this.activeHomeIndex;
      p.rig.passTargetRing.visible = passTarget === p;
    }

    this.syncVisualsFromState();
  }

  private stepHumanPlayer(
    player: PlayerAgent,
    input: TouchControlState,
    dt: number,
    homeHasBall: boolean
  ) {
    // Move player via 360° circular analog stick
    const mag = Math.hypot(input.moveX, input.moveY);
    const hasBall = this.ballOwner === player;

    if (player.tackleTimer > 0) {
      // Sliding tackle momentum
      player.position.addScaledVector(player.velocity, dt);
      player.velocity.multiplyScalar(Math.max(0, 1 - dt * 3.5));
      this.clampPlayerToPitch(player);
      return;
    }

    let speed = hasBall ? 6.95 : 7.55;
    if (input.sprint && mag > 0.1 && player.stamina > 0.05) {
      speed *= 1.32;
      player.stamina = Math.max(0, player.stamina - dt * 0.2);
    } else {
      player.stamina = Math.min(1, player.stamina + dt * 0.14);
    }
    if (input.jockey) speed *= 0.72;

    const targetVx = input.moveX * speed;
    const targetVz = input.moveY * speed;
    const damp = 1 - Math.exp(-15 * dt);
    player.velocity.x = THREE.MathUtils.lerp(player.velocity.x, targetVx, damp);
    player.velocity.z = THREE.MathUtils.lerp(player.velocity.z, targetVz, damp);
    player.position.addScaledVector(player.velocity, dt);
    this.clampPlayerToPitch(player);

    const speedSq = player.velocity.lengthSq();
    if (speedSq > 0.25) {
      const targetYaw = Math.atan2(player.velocity.x, player.velocity.z);
      player.facingYaw = lerpAngle(player.facingYaw, targetYaw, 1 - Math.exp(-16 * dt));
      player.gaitPhase += dt * Math.sqrt(speedSq) * 2.05;
    }

    // Actions while in possession
    if (hasBall && player.kickCooldown <= 0) {
      if (input.justPressedCross) {
        const target = this.findBestPassTarget(player, input, false);
        this.kickBallToTarget(player, target, 17.5, 1.4, false);
      } else if (input.justPressedTriangle) {
        const target = this.findBestPassTarget(player, input, true);
        this.kickBallToTarget(player, target, 20.5, 1.9, true);
      } else if (input.justPressedSquare) {
        const target = this.findBestPassTarget(player, input, true);
        this.kickBallToTarget(player, target, 18.5, 7.6, true);
      } else if (input.justReleasedCircle) {
        this.shootAtGoal(player, input);
      }
    } else if (!homeHasBall) {
      // Defensive actions
      if (input.justReleasedCircle && player.tackleTimer <= 0) {
        // Sliding tackle lunge
        const dirX = mag > 0.15 ? input.moveX / mag : Math.sin(player.facingYaw);
        const dirZ = mag > 0.15 ? input.moveY / mag : Math.cos(player.facingYaw);
        player.velocity.set(dirX * 12.2, 0, dirZ * 12.2);
        player.tackleTimer = 0.42;
        this.attemptDispossess(player, 1.85);
      } else if (input.justPressedCross) {
        // Defensive standing press toward ball
        _v1.subVectors(this.ballPos, player.position).setY(0);
        if (_v1.length() > 0.1) {
          _v1.normalize();
          player.position.addScaledVector(_v1, 0.35);
        }
        this.attemptDispossess(player, 1.45);
      }
    }
  }

  private stepTeamAI(
    team: 0 | 1,
    dt: number,
    teamHasPossession: boolean,
    allowCarrierAI: boolean
  ) {
    const shape = FORMATION_SHAPES[this.settings.formation];
    const attackDir = team === 0 ? 1 : -1;

    // Identify nearest AI chaser to ball when defending
    let chaser: PlayerAgent | null = null;
    if (!teamHasPossession) {
      let bestDist = Infinity;
      for (const p of this.players) {
        if (p.team !== team || p.isGoalkeeper) continue;
        if (!allowCarrierAI && p.roleIndex === this.activeHomeIndex) continue;
        const d = p.position.distanceToSquared(this.ballPos);
        if (d < bestDist) {
          bestDist = d;
          chaser = p;
        }
      }
    }

    for (const p of this.players) {
      if (p.team !== team) continue;
      if (!allowCarrierAI && p.roleIndex === this.activeHomeIndex) continue;

      if (p.isGoalkeeper) {
        this.stepGoalkeeperAI(p, dt);
        continue;
      }

      if (this.ballOwner === p && allowCarrierAI) {
        this.stepAICarrier(p, dt);
        continue;
      }

      // Compute dynamic tactical slot
      const slot = shape[p.roleIndex];
      let targetX = slot.nx * PITCH.HALF_LENGTH * attackDir;
      let targetZ = slot.nz * PITCH.HALF_WIDTH * attackDir;

      const ballShiftX = this.ballPos.x * 0.36;
      const ballShiftZ = this.ballPos.z * 0.24;
      targetX += ballShiftX + (teamHasPossession ? 7.5 * attackDir : -4.5 * attackDir);
      targetZ += ballShiftZ;

      // Press ball if designated chaser (or secondary press)
      const isSecondary = team === 0 && this.secondaryPressActive && p === chaser;
      if (p === chaser || isSecondary) {
        targetX = this.ballPos.x;
        targetZ = this.ballPos.z;
        if (this.ballOwner && this.ballOwner.team !== team) {
          this.attemptDispossess(p, 1.18);
        }
      }

      targetX = THREE.MathUtils.clamp(targetX, -PITCH.HALF_LENGTH + 2, PITCH.HALF_LENGTH - 2);
      targetZ = THREE.MathUtils.clamp(targetZ, -PITCH.HALF_WIDTH + 2, PITCH.HALF_WIDTH - 2);

      _v1.set(targetX - p.position.x, 0, targetZ - p.position.z);
      const dist = _v1.length();
      const desiredSpeed = p === chaser ? 6.6 : dist > 10 ? 6.4 : 4.8;

      if (dist > 0.45) {
        _v1.normalize().multiplyScalar(desiredSpeed);
      } else {
        _v1.set(0, 0, 0);
      }

      const damp = 1 - Math.exp(-10 * dt);
      p.velocity.lerp(_v1, damp);
      p.position.addScaledVector(p.velocity, dt);
      this.clampPlayerToPitch(p);

      const spdSq = p.velocity.lengthSq();
      if (spdSq > 0.2) {
        p.facingYaw = lerpAngle(p.facingYaw, Math.atan2(p.velocity.x, p.velocity.z), 1 - Math.exp(-12 * dt));
        p.gaitPhase += dt * Math.sqrt(spdSq) * 2.0;
      } else {
        // Face ball when stationary
        const ballYaw = Math.atan2(this.ballPos.x - p.position.x, this.ballPos.z - p.position.z);
        p.facingYaw = lerpAngle(p.facingYaw, ballYaw, 1 - Math.exp(-6 * dt));
      }
    }
  }

  private stepAICarrier(carrier: PlayerAgent, dt: number) {
    const attackDir = carrier.team === 0 ? 1 : -1;
    const goalX = attackDir * PITCH.HALF_LENGTH;
    const distToGoal = Math.abs(goalX - carrier.position.x);

    this.aiDecisionTimer -= dt;
    if (this.aiDecisionTimer <= 0) {
      this.aiDecisionTimer = 0.35 + Math.random() * 0.35;
      this.aiDribbleAngle = (Math.random() - 0.5) * 0.45;

      // Shoot if in range!
      if (distToGoal < 23 && Math.abs(carrier.position.z) < 16 && carrier.kickCooldown <= 0) {
        const aimZ = (Math.random() - 0.5) * (PITCH.GOAL_WIDTH * 0.72);
        _v2.set(goalX - carrier.position.x, 0, aimZ - carrier.position.z).normalize();
        this.releaseBallKick(carrier, _v2, 23 + Math.random() * 5, 2.2 + Math.random() * 2.2);
        this.excitement = Math.max(this.excitement, 0.7);
        return;
      }

      // Pass if pressured
      let nearestOppDist = Infinity;
      for (const other of this.players) {
        if (other.team !== carrier.team) {
          const d = other.position.distanceTo(carrier.position);
          if (d < nearestOppDist) nearestOppDist = d;
        }
      }
      if (nearestOppDist < 4.2 && carrier.kickCooldown <= 0) {
        const mate = this.findBestAIForwardPass(carrier);
        if (mate) {
          this.kickBallToTarget(carrier, mate, 16.5, 1.3, false);
          return;
        }
      }
    }

    // Dribble toward opponent goal
    const targetZ = THREE.MathUtils.clamp(
      carrier.position.z * 0.7 + Math.sin(this.aiDribbleAngle) * 8,
      -PITCH.HALF_WIDTH + 4,
      PITCH.HALF_WIDTH - 4
    );
    _v1.set(goalX - carrier.position.x, 0, targetZ - carrier.position.z).normalize().multiplyScalar(6.5);
    carrier.velocity.lerp(_v1, 1 - Math.exp(-10 * dt));
    carrier.position.addScaledVector(carrier.velocity, dt);
    this.clampPlayerToPitch(carrier);
    carrier.facingYaw = lerpAngle(
      carrier.facingYaw,
      Math.atan2(carrier.velocity.x, carrier.velocity.z),
      1 - Math.exp(-12 * dt)
    );
    carrier.gaitPhase += dt * carrier.velocity.length() * 2.0;
  }

  private stepGoalkeeperAI(gk: PlayerAgent, dt: number) {
    const homeSign = gk.team === 0 ? -1 : 1;
    const baseGoalX = homeSign * (PITCH.HALF_LENGTH - 1.5);

    let targetX = baseGoalX;
    let targetZ = THREE.MathUtils.clamp(this.ballPos.z * 0.34, -PITCH.GOAL_HALF_WIDTH + 0.5, PITCH.GOAL_HALF_WIDTH - 0.5);

    // Goalkeeper rush (Triangle when Home defends, or close threat)
    const rush = (gk.team === 0 && this.gkRushActive) || Math.abs(this.ballPos.x - baseGoalX) < 11;
    if (rush && !this.ballOwner) {
      targetX = THREE.MathUtils.lerp(baseGoalX, this.ballPos.x, 0.55);
      targetZ = THREE.MathUtils.clamp(this.ballPos.z, -10, 10);
    }

    _v1.set(targetX - gk.position.x, 0, targetZ - gk.position.z);
    const dist = _v1.length();
    if (dist > 0.15) {
      _v1.normalize().multiplyScalar(rush ? 7.2 : 5.4);
    } else {
      _v1.set(0, 0, 0);
    }
    gk.velocity.lerp(_v1, 1 - Math.exp(-12 * dt));
    gk.position.addScaledVector(gk.velocity, dt);
    gk.facingYaw = Math.atan2(this.ballPos.x - gk.position.x, this.ballPos.z - gk.position.z);
    gk.gaitPhase += dt * gk.velocity.length() * 1.8;

    // GK distribution if GK picks up ball
    if (this.ballOwner === gk && gk.kickCooldown <= 0) {
      const mate = this.findBestAIForwardPass(gk);
      if (mate) {
        this.kickBallToTarget(gk, mate, 20, 4.5, true);
      }
    }

    // Diving save interception on fast incoming shots
    if (!this.ballOwner && Math.abs(this.ballPos.x - gk.position.x) < 2.2) {
      const distToBall = gk.position.distanceTo(_v2.set(this.ballPos.x, 0, this.ballPos.z));
      if (distToBall < 1.95 && this.ballPos.y < 2.35 && this.ballVel.length() > 10) {
        // Parry / save!
        gk.diveSide = this.ballPos.z > gk.position.z ? 1 : -1;
        gk.tackleTimer = 0.5;
        this.ballVel.x = -homeSign * (7 + Math.random() * 4);
        this.ballVel.z = (Math.random() - 0.5) * 11;
        this.ballVel.y = 3.2;
        this.audio.playKick(0.8);
        this.audio.playCrowdRoar(0.65);
        this.bannerText = 'GREAT SAVE!';
        setTimeout(() => {
          if (this.bannerText === 'GREAT SAVE!') this.bannerText = null;
        }, 1200);
      }
    }
  }

  private findBestPassTarget(
    passer: PlayerAgent,
    input: TouchControlState,
    preferForward: boolean
  ): PlayerAgent | null {
    const aimMag = Math.hypot(input.moveX, input.moveY);
    const aimX = aimMag > 0.15 ? input.moveX / aimMag : Math.sin(passer.facingYaw);
    const aimZ = aimMag > 0.15 ? input.moveY / aimMag : Math.cos(passer.facingYaw);
    const attackDir = passer.team === 0 ? 1 : -1;

    let best: PlayerAgent | null = null;
    let bestScore = -Infinity;

    for (const mate of this.players) {
      if (mate.team !== passer.team || mate === passer) continue;
      _v1.subVectors(mate.position, passer.position).setY(0);
      const dist = _v1.length();
      if (dist < 2.5 || dist > 55) continue;

      _v1.divideScalar(dist);
      const dot = _v1.x * aimX + _v1.z * aimZ;
      const forwardBonus = preferForward ? (mate.position.x - passer.position.x) * attackDir * 0.04 : 0;
      const distPenalty = dist * 0.018;
      const score = dot * 2.2 + forwardBonus - distPenalty;

      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  private findBestAIForwardPass(passer: PlayerAgent): PlayerAgent | null {
    const attackDir = passer.team === 0 ? 1 : -1;
    let best: PlayerAgent | null = null;
    let bestScore = -Infinity;
    for (const mate of this.players) {
      if (mate.team !== passer.team || mate === passer || mate.isGoalkeeper) continue;
      const dx = (mate.position.x - passer.position.x) * attackDir;
      const dist = mate.position.distanceTo(passer.position);
      if (dist < 4 || dist > 38) continue;
      const score = dx * 0.15 - dist * 0.04 + Math.random() * 1.5;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  private kickBallToTarget(
    passer: PlayerAgent,
    target: PlayerAgent | null,
    speed: number,
    loftY: number,
    throughLead: boolean
  ) {
    if (!target) {
      _v3.set(Math.sin(passer.facingYaw), 0, Math.cos(passer.facingYaw));
      this.releaseBallKick(passer, _v3, speed, loftY);
      return;
    }

    // Offside check for forward passes in opponent half
    const attackDir = passer.team === 0 ? 1 : -1;
    if (
      target.position.x * attackDir > 0 &&
      target.position.x * attackDir > passer.position.x * attackDir + 2 &&
      this.isPlayerOffside(target)
    ) {
      this.offsideFlag = true;
      this.offsideTimer = 1.8;
    }

    const leadTime = throughLead ? 0.45 : 0.2;
    _v3.set(
      target.position.x + target.velocity.x * leadTime - passer.position.x,
      0,
      target.position.z + target.velocity.z * leadTime - passer.position.z
    );
    if (_v3.lengthSq() < 0.01) {
      _v3.set(attackDir, 0, 0);
    } else {
      _v3.normalize();
    }
    this.releaseBallKick(passer, _v3, speed, loftY);

    if (passer.team === 0 && !target.isGoalkeeper) {
      this.activeHomeIndex = target.roleIndex;
    }
  }

  private isPlayerOffside(candidate: PlayerAgent): boolean {
    const oppTeam = candidate.team === 0 ? 1 : 0;
    const attackDir = candidate.team === 0 ? 1 : -1;
    let aheadCount = 0;
    for (const opp of this.players) {
      if (opp.team !== oppTeam) continue;
      if (opp.position.x * attackDir >= candidate.position.x * attackDir) {
        aheadCount++;
      }
    }
    return aheadCount < 2;
  }

  private shootAtGoal(shooter: PlayerAgent, input: TouchControlState) {
    const goalX = shooter.team === 0 ? PITCH.HALF_LENGTH : -PITCH.HALF_LENGTH;
    const aimZ = THREE.MathUtils.clamp(input.moveY * (PITCH.GOAL_HALF_WIDTH * 0.92), -3.2, 3.2);
    _v3.set(goalX - shooter.position.x, 0, aimZ - shooter.position.z).normalize();

    const power = 21 + input.shotCharge * 13;
    const loft = 1.6 + input.shotCharge * 4.4;
    this.releaseBallKick(shooter, _v3, power, loft);
    this.cameraShake = 0.25 + input.shotCharge * 0.35;
    this.excitement = Math.max(this.excitement, 0.75);
    if (input.shotCharge > 0.55) {
      this.audio.playCrowdRoar(0.75);
    }
  }

  private releaseBallKick(kicker: PlayerAgent, dirXZ: THREE.Vector3, speed: number, loftY: number) {
    this.ballOwner = null;
    this.lastTouchTeam = kicker.team;
    this.lastTouchPlayer = kicker;
    this.looseBallTimer = 0;
    kicker.kickCooldown = 0.32;

    this.ballPos.set(
      kicker.position.x + dirXZ.x * 0.7,
      PITCH.BALL_RADIUS + 0.04,
      kicker.position.z + dirXZ.z * 0.7
    );
    this.ballVel.set(dirXZ.x * speed, loftY, dirXZ.z * speed);
    this.ballSpin.set(0, dirXZ.z * 2.2, 0);
    this.audio.playKick(Math.min(1, speed / 30));
  }

  private attemptDispossess(tackler: PlayerAgent, reach: number) {
    if (!this.ballOwner || this.ballOwner.team === tackler.team) return;
    if (tackler.position.distanceTo(this.ballOwner.position) <= reach) {
      this.ballOwner.kickCooldown = 0.55;
      this.ballOwner = tackler;
      this.lastTouchTeam = tackler.team;
      this.lastTouchPlayer = tackler;
      tackler.kickCooldown = 0.2;
      if (tackler.team === 0 && !tackler.isGoalkeeper) {
        this.activeHomeIndex = tackler.roleIndex;
      }
      this.audio.playKick(0.4);
    }
  }

  private checkBallPickup() {
    if (this.looseBallTimer < 0.14 || this.ballPos.y > 1.35) return;
    for (const p of this.players) {
      if (p.kickCooldown > 0) continue;
      const dx = this.ballPos.x - p.position.x;
      const dz = this.ballPos.z - p.position.z;
      const pickupRadius = p.isGoalkeeper ? 1.15 : 0.88;
      if (dx * dx + dz * dz < pickupRadius * pickupRadius) {
        this.ballOwner = p;
        this.lastTouchTeam = p.team;
        this.lastTouchPlayer = p;
        return;
      }
    }
  }

  private switchToBestDefender() {
    let bestIdx = this.activeHomeIndex;
    let bestDist = Infinity;
    for (const p of this.players) {
      if (p.team !== 0 || p.isGoalkeeper || p.roleIndex === this.activeHomeIndex) continue;
      const d = p.position.distanceToSquared(this.ballPos);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = p.roleIndex;
      }
    }
    this.activeHomeIndex = bestIdx;
  }

  private stepBallPhysics(dt: number, checkRules: boolean) {
    const airborne = this.ballPos.y > PITCH.BALL_RADIUS + 0.015;
    if (airborne) {
      this.ballVel.y -= 18.5 * dt;
      // Subtle Magnus curve
      this.ballVel.x += this.ballSpin.y * this.ballVel.z * 0.015 * dt;
      this.ballVel.z -= this.ballSpin.y * this.ballVel.x * 0.015 * dt;
      this.ballVel.multiplyScalar(Math.max(0, 1 - 0.22 * dt));
    } else {
      this.ballVel.x *= Math.max(0, 1 - 1.25 * dt);
      this.ballVel.z *= Math.max(0, 1 - 1.25 * dt);
    }

    this.ballPos.addScaledVector(this.ballVel, dt);

    if (this.ballPos.y < PITCH.BALL_RADIUS) {
      this.ballPos.y = PITCH.BALL_RADIUS;
      if (this.ballVel.y < -1.1) {
        this.ballVel.y = -this.ballVel.y * 0.6;
      } else {
        this.ballVel.y = 0;
      }
    }

    // Goalpost collision bounce
    for (const sx of [-1, 1]) {
      const postX = sx * PITCH.HALF_LENGTH;
      for (const sz of [-1, 1]) {
        const postZ = sz * PITCH.GOAL_HALF_WIDTH;
        const dx = this.ballPos.x - postX;
        const dz = this.ballPos.z - postZ;
        const dSq = dx * dx + dz * dz;
        if (dSq < 0.14 && this.ballPos.y < PITCH.GOAL_HEIGHT + 0.1) {
          this.ballVel.x = -this.ballVel.x * 0.75;
          this.ballVel.z += Math.sign(dz) * 4;
          this.audio.playGoalPostClang();
        }
      }
    }

    // Visual rolling rotation
    const speedSq = this.ballVel.x * this.ballVel.x + this.ballVel.z * this.ballVel.z;
    if (speedSq > 0.02) {
      _rollAxis.set(this.ballVel.x, 0, this.ballVel.z).crossVectors(_up, _rollAxis).normalize();
      const angle = (Math.sqrt(speedSq) * dt) / PITCH.BALL_RADIUS;
      this.ballVisual.sphere.rotateOnWorldAxis(_rollAxis, angle);
    }

    if (!checkRules) {
      // Keep ball inside stadium during Title scrimmage or Goal celebration
      if (this.phase === 'TITLE') {
        if (Math.abs(this.ballPos.x) > PITCH.HALF_LENGTH - 1) this.ballVel.x *= -0.8;
        if (Math.abs(this.ballPos.z) > PITCH.HALF_WIDTH - 1) this.ballVel.z *= -0.8;
        this.ballPos.x = THREE.MathUtils.clamp(this.ballPos.x, -PITCH.HALF_LENGTH + 1, PITCH.HALF_LENGTH - 1);
        this.ballPos.z = THREE.MathUtils.clamp(this.ballPos.z, -PITCH.HALF_WIDTH + 1, PITCH.HALF_WIDTH - 1);
      } else if (this.phase === 'GOAL') {
        this.ballPos.x = THREE.MathUtils.clamp(
          this.ballPos.x,
          -PITCH.HALF_LENGTH - PITCH.GOAL_DEPTH + 0.3,
          PITCH.HALF_LENGTH + PITCH.GOAL_DEPTH - 0.3
        );
        this.ballPos.z = THREE.MathUtils.clamp(this.ballPos.z, -PITCH.GOAL_HALF_WIDTH + 0.3, PITCH.GOAL_HALF_WIDTH - 0.3);
      }
      return;
    }

    // Goal detection
    const inMouthZ = Math.abs(this.ballPos.z) < PITCH.GOAL_HALF_WIDTH;
    const underBar = this.ballPos.y < PITCH.GOAL_HEIGHT;

    if (this.ballPos.x > PITCH.HALF_LENGTH + 0.15 && inMouthZ && underBar) {
      this.handleGoalScored(0);
      return;
    }
    if (this.ballPos.x < -PITCH.HALF_LENGTH - 0.15 && inMouthZ && underBar) {
      this.handleGoalScored(1);
      return;
    }

    // Touchline / Endline Out-of-bounds restart
    if (Math.abs(this.ballPos.z) > PITCH.HALF_WIDTH + 0.35) {
      this.triggerSetPiece('THROW-IN', new THREE.Vector3(
        THREE.MathUtils.clamp(this.ballPos.x, -PITCH.HALF_LENGTH + 2, PITCH.HALF_LENGTH - 2),
        PITCH.BALL_RADIUS,
        Math.sign(this.ballPos.z) * (PITCH.HALF_WIDTH - 0.8)
      ));
    } else if (Math.abs(this.ballPos.x) > PITCH.HALF_LENGTH + 0.35) {
      const endSign = Math.sign(this.ballPos.x);
      const defendingTeam: 0 | 1 = endSign > 0 ? 1 : 0;
      if (this.lastTouchTeam === defendingTeam) {
        this.triggerSetPiece('CORNER KICK', new THREE.Vector3(
          endSign * (PITCH.HALF_LENGTH - 0.8),
          PITCH.BALL_RADIUS,
          Math.sign(this.ballPos.z || 1) * (PITCH.HALF_WIDTH - 0.8)
        ));
      } else {
        this.triggerSetPiece('GOAL KICK', new THREE.Vector3(
          endSign * (PITCH.HALF_LENGTH - 5.5),
          PITCH.BALL_RADIUS,
          0
        ));
      }
    }
  }

  private handleGoalScored(scoringTeam: 0 | 1) {
    if (scoringTeam === 0) this.homeScore++;
    else this.awayScore++;

    this.lastTouchTeam = scoringTeam;
    this.phase = 'GOAL';
    this.phaseTimer = 2.8;
    this.excitement = 1.0;
    this.cameraShake = 0.6;
    this.cameraMode = 'GOAL_CAM';
    this.goalScorerPos.copy(this.lastTouchPlayer?.position ?? this.ballPos);
    this.bannerText = `GOAL! ${TEAM_CONFIGS[scoringTeam].name}`;
    this.audio.playWhistle('goal');
    this.audio.playCrowdRoar(1.0);
  }

  private triggerSetPiece(label: string, spot: THREE.Vector3) {
    this.ballOwner = null;
    this.ballPos.copy(spot);
    this.ballVel.set(0, 0, 0);
    this.phase = 'OUT';
    this.phaseTimer = 0.85;
    this.bannerText = label;
    this.audio.playWhistle('short');

    // Place nearest player of opposing team near restart spot
    const restartTeam: 0 | 1 = this.lastTouchTeam === 0 ? 1 : 0;
    let nearest: PlayerAgent | null = null;
    let bestD = Infinity;
    for (const p of this.players) {
      if (p.team !== restartTeam || p.isGoalkeeper) continue;
      const d = p.position.distanceToSquared(spot);
      if (d < bestD) {
        bestD = d;
        nearest = p;
      }
    }
    if (nearest) {
      nearest.position.set(spot.x, 0, spot.z);
      if (nearest.team === 0) this.activeHomeIndex = nearest.roleIndex;
    }
  }

  private clampPlayerToPitch(p: PlayerAgent) {
    p.position.x = THREE.MathUtils.clamp(p.position.x, -PITCH.HALF_LENGTH - 1.2, PITCH.HALF_LENGTH + 1.2);
    p.position.z = THREE.MathUtils.clamp(p.position.z, -PITCH.HALF_WIDTH - 1.2, PITCH.HALF_WIDTH + 1.2);
  }

  private syncVisualsFromState() {
    this.ballVisual.group.position.set(this.ballPos.x, 0, this.ballPos.z);
    this.ballVisual.sphere.position.y = this.ballPos.y;
    const heightScale = Math.max(0.4, 1 - (this.ballPos.y - PITCH.BALL_RADIUS) * 0.14);
    this.ballVisual.shadow.scale.setScalar(heightScale);

    for (const p of this.players) {
      const rig = p.rig;
      rig.root.position.copy(p.position);
      rig.root.rotation.y = p.facingYaw;

      const speed = p.velocity.length();
      const stride = Math.min(0.85, speed * 0.11);

      if (p.diveSide !== 0) {
        rig.bodyPivot.rotation.z = p.diveSide * 1.15;
        rig.bodyPivot.position.y = 0.35;
      } else if (p.tackleTimer > 0) {
        rig.bodyPivot.rotation.x = -0.85;
        rig.bodyPivot.position.y = 0.18;
      } else {
        rig.bodyPivot.rotation.z = 0;
        rig.bodyPivot.rotation.x = Math.min(0.16, speed * 0.02);
        rig.bodyPivot.position.y = Math.abs(Math.sin(p.gaitPhase * 2)) * stride * 0.06;
      }

      if (rig.mixer) {
        rig.mixer.update(this.lastStepDt);
        const runWeight = THREE.MathUtils.clamp(speed / 6.5, 0, 1);
        if (rig.idleAction && rig.runAction) {
          rig.idleAction.setEffectiveWeight(1 - runWeight);
          rig.runAction.setEffectiveWeight(runWeight);
        } else if (rig.idleAction) {
          rig.idleAction.timeScale = 0.6 + runWeight * 1.4;
        }
      } else if (this.phase !== 'GOAL') {
        const swing = Math.sin(p.gaitPhase) * stride;
        rig.leftLegPivot.rotation.x = swing;
        rig.rightLegPivot.rotation.x = -swing;
        rig.leftArmPivot.rotation.x = -swing * 0.85;
        rig.rightArmPivot.rotation.x = swing * 0.85;
      }
    }
  }

  private recordReplayFrame(dt: number) {
    this.replaySampleAccum += dt;
    if (this.replaySampleAccum < 1 / 30) return;
    this.replaySampleAccum = 0;

    this.replayBuffer.push({
      ballPos: [this.ballPos.x, this.ballPos.y, this.ballPos.z],
      ballQuat: [
        this.ballVisual.sphere.quaternion.x,
        this.ballVisual.sphere.quaternion.y,
        this.ballVisual.sphere.quaternion.z,
        this.ballVisual.sphere.quaternion.w,
      ],
      players: this.players.map((p) => ({
        x: p.position.x,
        y: p.position.y,
        z: p.position.z,
        yaw: p.facingYaw,
        gait: p.gaitPhase,
      })),
    });

    if (this.replayBuffer.length > REPLAY_MAX_FRAMES) {
      this.replayBuffer.shift();
    }
  }

  private stepReplayPlayback(dt: number, camera: THREE.PerspectiveCamera) {
    this.replayCursor += dt * 24; // 0.8x slow-motion broadcast replay
    const idx = Math.floor(this.replayCursor);
    if (idx >= this.replayBuffer.length) {
      this.stopInstantReplay();
      return;
    }

    const frame = this.replayBuffer[idx];
    this.ballVisual.group.position.set(frame.ballPos[0], 0, frame.ballPos[2]);
    this.ballVisual.sphere.position.y = frame.ballPos[1];
    this.ballVisual.sphere.quaternion.set(
      frame.ballQuat[0],
      frame.ballQuat[1],
      frame.ballQuat[2],
      frame.ballQuat[3]
    );

    for (let i = 0; i < this.players.length; i++) {
      const pf = frame.players[i];
      const rig = this.players[i].rig;
      rig.root.position.set(pf.x, pf.y, pf.z);
      rig.root.rotation.y = pf.yaw;
      rig.activeRing.visible = false;
      rig.passTargetRing.visible = false;
    }

    // Tight dramatic sideline replay angle
    _camTarget.set(frame.ballPos[0], 0.8, frame.ballPos[2]);
    _camDesiredPos.set(frame.ballPos[0] - 9, 6.2, frame.ballPos[2] + 15);
    camera.position.lerp(_camDesiredPos, 1 - Math.exp(-8 * dt));
    camera.lookAt(_camTarget);
    camera.fov = THREE.MathUtils.lerp(camera.fov, 32, 1 - Math.exp(-6 * dt));
    camera.updateProjectionMatrix();
  }

  private updateTitleCamera(elapsed: number, camera: THREE.PerspectiveCamera) {
    const angle = elapsed * 0.14;
    camera.position.set(Math.sin(angle) * 46, 20 + Math.sin(elapsed * 0.25) * 2.5, Math.cos(angle) * 42);
    camera.lookAt(this.ballPos.x * 0.35, 1.5, this.ballPos.z * 0.35);
    camera.fov = 40;
    camera.updateProjectionMatrix();
  }

  private updateBroadcastCamera(dt: number, camera: THREE.PerspectiveCamera) {
    const alpha = 1 - Math.exp(-6.2 * dt);

    if (this.cameraMode === 'GOAL_CAM') {
      _camDesiredPos.set(
        THREE.MathUtils.clamp(this.goalScorerPos.x * 0.85, -42, 42),
        3.6,
        this.goalScorerPos.z + 11
      );
      camera.position.lerp(_camDesiredPos, alpha);
      camera.lookAt(this.goalScorerPos.x, 1.15, this.goalScorerPos.z);
      camera.fov = THREE.MathUtils.lerp(camera.fov, 32, alpha);
      camera.updateProjectionMatrix();
      return;
    }

    // Guarantee the ball never exits visible frame: clamp focus inside pitch & adjust zoom
    const wideScale = this.cameraMode === 'TACTICAL_WIDE' ? 1.24 : 1.0;
    const lookAheadX = THREE.MathUtils.clamp(this.ballVel.x * 0.18, -5, 5);
    _camTarget.set(
      THREE.MathUtils.clamp(this.ballPos.x * 0.9 + lookAheadX, -PITCH.HALF_LENGTH * 0.86, PITCH.HALF_LENGTH * 0.86),
      0.5,
      THREE.MathUtils.clamp(this.ballPos.z * 0.62, -PITCH.HALF_WIDTH * 0.62, PITCH.HALF_WIDTH * 0.62)
    );
    this.smoothedCamFocus.lerp(_camTarget, alpha);

    const shakeX = this.cameraShake > 0.01 ? (Math.random() - 0.5) * this.cameraShake * 0.35 : 0;
    const shakeY = this.cameraShake > 0.01 ? (Math.random() - 0.5) * this.cameraShake * 0.35 : 0;

    _camDesiredPos.set(
      this.smoothedCamFocus.x + shakeX,
      this.settings.cameraHeight * wideScale + shakeY,
      this.smoothedCamFocus.z + 31.5 * wideScale
    );

    camera.position.lerp(_camDesiredPos, alpha);
    camera.lookAt(this.smoothedCamFocus);
    const targetFov = this.settings.cameraFov * (this.cameraMode === 'TACTICAL_WIDE' ? 1.08 : 1.0);
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, alpha);
      camera.updateProjectionMatrix();
    }
  }

  private buildTacticalOverlayData(): TacticalOverlayData {
    const mapDot = (p: PlayerAgent): TacticalPlayerDot => ({
      id: p.id,
      roleCode: p.roleCode,
      xNorm: THREE.MathUtils.clamp((p.position.x + PITCH.HALF_LENGTH) / PITCH.LENGTH, 0.02, 0.98),
      zNorm: THREE.MathUtils.clamp((p.position.z + PITCH.HALF_WIDTH) / PITCH.WIDTH, 0.03, 0.97),
      vxNorm: THREE.MathUtils.clamp(p.velocity.x / 9.5, -1, 1),
      vzNorm: THREE.MathUtils.clamp(p.velocity.z / 9.5, -1, 1),
      isActive: p.team === 0 && p.roleIndex === this.activeHomeIndex,
      isGk: p.isGoalkeeper,
    });

    const homePlayers: TacticalPlayerDot[] = [];
    const awayPlayers: TacticalPlayerDot[] = [];
    for (const p of this.players) {
      if (p.team === 0) homePlayers.push(mapDot(p));
      else awayPlayers.push(mapDot(p));
    }

    return {
      visible: this.settings.showTacticalOverlay,
      activeFormation: this.settings.formation,
      ballXNorm: THREE.MathUtils.clamp((this.ballPos.x + PITCH.HALF_LENGTH) / PITCH.LENGTH, 0.01, 0.99),
      ballZNorm: THREE.MathUtils.clamp((this.ballPos.z + PITCH.HALF_WIDTH) / PITCH.WIDTH, 0.01, 0.99),
      homePlayers,
      awayPlayers,
    };
  }

  getHudSnapshot(input: TouchControlState): MatchHudSnapshot {
    const active = this.players[this.activeHomeIndex];
    return {
      phase: this.phase,
      homeName: TEAM_CONFIGS[0].name,
      awayName: TEAM_CONFIGS[1].name,
      homeScore: this.homeScore,
      awayScore: this.awayScore,
      clockSeconds: this.clockSeconds,
      half: this.clockSeconds < MATCH_DURATION_SECONDS / 2 ? 1 : 2,
      activePlayerName: active.name,
      activePlayerNumber: active.number,
      activeStamina: active.stamina,
      shotCharge: input.shotCharge,
      possessingTeam: this.ballOwner ? this.ballOwner.team : -1,
      bannerText: this.bannerText,
      offsideFlag: this.offsideFlag,
      gkRushActive: this.gkRushActive,
      cameraMode: this.cameraMode,
      graphicsPreset: this.graphicsPreset,
      fpsEstimate: this.fpsEstimate,
      replayAvailable: this.replayBuffer.length >= 15,
      isReplaying: this.isReplaying,
      tactical: this.buildTacticalOverlayData(),
    };
  }

  dispose() {
    this.assetFactory.dispose();
    this.ballVisual.dispose();
  }
}

function lerpAngle(current: number, target: number, t: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * t;
}
