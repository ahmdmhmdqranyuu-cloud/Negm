import * as THREE from 'three';
import { PITCH, TEAM_CONFIGS } from './constants.ts';
import { instantiateGlbPlayer, LoadedGlbPlayerTemplate } from './glbPipeline.ts';
import {
  createContactShadowTexture,
  createJerseyNumberTexture,
  createSoccerBallTexture,
} from './textures.ts';
import { PlayerRigParts } from './types.ts';

interface TeamKitEntry {
  jerseyMat: THREE.MeshStandardMaterial;
  sleeveMat: THREE.MeshStandardMaterial;
  shortsMat: THREE.MeshStandardMaterial;
  number: number;
  isGoalkeeper: boolean;
}

export class PlayerAssetFactory {
  // Sculpted Lathe athletic torso (waist taper -> chest -> shoulders)
  private torsoGeo: THREE.LatheGeometry;
  private collarGeo = new THREE.TorusGeometry(0.115, 0.022, 8, 18);
  private neckGeo = new THREE.CylinderGeometry(0.055, 0.064, 0.1, 10);
  private shortsGeo = new THREE.CylinderGeometry(0.195, 0.185, 0.25, 14);
  private headGeo = new THREE.SphereGeometry(0.138, 18, 16);
  private hairGeo = new THREE.SphereGeometry(0.145, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
  private thighGeo = new THREE.CapsuleGeometry(0.068, 0.22, 6, 10);
  private sockGeo = new THREE.CylinderGeometry(0.052, 0.044, 0.3, 10);
  private bootGeo = new THREE.BoxGeometry(0.105, 0.075, 0.23);
  private armGeo = new THREE.CapsuleGeometry(0.046, 0.34, 6, 10);
  private handGeo = new THREE.SphereGeometry(0.046, 10, 8);
  private shadowGeo = new THREE.PlaneGeometry(1.15, 1.15);
  private ringGeo = new THREE.RingGeometry(0.55, 0.72, 28);

  private shadowTex: THREE.CanvasTexture;
  private disposables: Array<{ dispose: () => void }> = [];

  private skinTones = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac];
  private hairColors = [0x171717, 0x3b271a, 0x6b4423, 0x262626];

  private sharedSkinMats: THREE.MeshStandardMaterial[];
  private sharedHairMats: THREE.MeshStandardMaterial[];
  private sharedBootMat: THREE.MeshStandardMaterial;
  private sharedGloveMat: THREE.MeshStandardMaterial;
  private sharedShadowMat: THREE.MeshBasicMaterial;
  private activeRingMat: THREE.MeshBasicMaterial;
  private passTargetRingMat: THREE.MeshBasicMaterial;

  private teamKits: Record<0 | 1, TeamKitEntry[]> = { 0: [], 1: [] };

  constructor() {
    // Athletic Lathe profile for realistic footballer jersey silhouette
    const torsoPoints = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.175, 0.0),
      new THREE.Vector2(0.165, 0.18),
      new THREE.Vector2(0.215, 0.42),
      new THREE.Vector2(0.235, 0.52),
      new THREE.Vector2(0.12, 0.58),
      new THREE.Vector2(0.0, 0.58),
    ];
    this.torsoGeo = new THREE.LatheGeometry(torsoPoints, 16);
    this.torsoGeo.scale(1.0, 1.0, 0.66);

    this.shadowTex = createContactShadowTexture();
    this.disposables.push(
      this.torsoGeo,
      this.collarGeo,
      this.neckGeo,
      this.shortsGeo,
      this.headGeo,
      this.hairGeo,
      this.thighGeo,
      this.sockGeo,
      this.bootGeo,
      this.armGeo,
      this.handGeo,
      this.shadowGeo,
      this.ringGeo,
      this.shadowTex
    );

    this.sharedSkinMats = this.skinTones.map((c) => {
      const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.68, metalness: 0.02 });
      this.disposables.push(m);
      return m;
    });
    this.sharedHairMats = this.hairColors.map((c) => {
      const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.88, metalness: 0.0 });
      this.disposables.push(m);
      return m;
    });
    this.sharedBootMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.32,
      metalness: 0.28,
    });
    this.sharedGloveMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.45,
      metalness: 0.08,
    });
    this.sharedShadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this.activeRingMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.passTargetRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });

    this.disposables.push(
      this.sharedBootMat,
      this.sharedGloveMat,
      this.sharedShadowMat,
      this.activeRingMat,
      this.passTargetRingMat
    );
  }

  createPlayerRig(team: 0 | 1, number: number, isGoalkeeper: boolean, seed: number): PlayerRigParts {
    const cfg = TEAM_CONFIGS[team];
    const jerseyHex = isGoalkeeper ? cfg.gkJerseyHex : cfg.jerseyHex;

    const jerseyTex = createJerseyNumberTexture(jerseyHex, cfg.accentHex, number);
    const jerseyMat = new THREE.MeshStandardMaterial({
      map: jerseyTex,
      roughness: 0.74,
      metalness: 0.05,
    });
    const sleeveMat = new THREE.MeshStandardMaterial({
      color: jerseyHex,
      roughness: 0.74,
      metalness: 0.05,
    });
    const shortsMat = new THREE.MeshStandardMaterial({
      color: isGoalkeeper ? 0x1e293b : cfg.shortsHex,
      roughness: 0.82,
      metalness: 0.02,
    });
    const collarMat = new THREE.MeshStandardMaterial({
      color: cfg.accentHex,
      roughness: 0.42,
      metalness: 0.18,
    });
    this.disposables.push(jerseyTex, jerseyMat, sleeveMat, shortsMat, collarMat);
    this.teamKits[team].push({ jerseyMat, sleeveMat, shortsMat, number, isGoalkeeper });

    const skinMat = this.sharedSkinMats[seed % this.sharedSkinMats.length];
    const hairMat = this.sharedHairMats[(seed * 3) % this.sharedHairMats.length];

    const root = new THREE.Group();
    root.name = `Player_${team}_${number}`;

    // Contact shadow grounded at y = 0.025
    const shadowMesh = new THREE.Mesh(this.shadowGeo, this.sharedShadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = 0.025;
    root.add(shadowMesh);

    const activeRing = new THREE.Mesh(this.ringGeo, this.activeRingMat);
    activeRing.rotation.x = -Math.PI / 2;
    activeRing.position.y = 0.032;
    activeRing.visible = false;
    root.add(activeRing);

    const passTargetRing = new THREE.Mesh(this.ringGeo, this.passTargetRingMat);
    passTargetRing.rotation.x = -Math.PI / 2;
    passTargetRing.position.y = 0.031;
    passTargetRing.scale.setScalar(0.82);
    passTargetRing.visible = false;
    root.add(passTargetRing);

    const bodyPivot = new THREE.Group();
    bodyPivot.name = 'ProceduralAthlete';
    root.add(bodyPivot);

    // 1. Sculpted Torso Jersey
    const torso = new THREE.Mesh(this.torsoGeo, jerseyMat);
    torso.name = 'JerseyTorso';
    torso.position.y = 0.78;
    torso.castShadow = true;
    torso.receiveShadow = true;
    bodyPivot.add(torso);

    // 2. Collar trim
    const collar = new THREE.Mesh(this.collarGeo, collarMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.35;
    bodyPivot.add(collar);

    // 3. Neck
    const neck = new THREE.Mesh(this.neckGeo, skinMat);
    neck.position.y = 1.38;
    bodyPivot.add(neck);

    // 4. Shorts
    const shorts = new THREE.Mesh(this.shortsGeo, shortsMat);
    shorts.position.y = 0.69;
    shorts.scale.set(1.0, 1.0, 0.72);
    shorts.castShadow = true;
    bodyPivot.add(shorts);

    // 5. Head
    const head = new THREE.Mesh(this.headGeo, skinMat);
    head.position.y = 1.53;
    head.castShadow = true;
    bodyPivot.add(head);

    // 6. Hair cap
    const hair = new THREE.Mesh(this.hairGeo, hairMat);
    hair.position.y = 1.545;
    hair.rotation.x = -0.15;
    bodyPivot.add(hair);

    // 7-8. Articulated Thigh + Sock + Boot Legs
    const makeLeg = (xOffset: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(xOffset, 0.62, 0);

      const thigh = new THREE.Mesh(this.thighGeo, shortsMat);
      thigh.position.y = -0.15;
      thigh.castShadow = true;
      pivot.add(thigh);

      const sock = new THREE.Mesh(this.sockGeo, sleeveMat);
      sock.position.y = -0.43;
      sock.castShadow = true;
      pivot.add(sock);

      const boot = new THREE.Mesh(this.bootGeo, this.sharedBootMat);
      boot.position.set(0, -0.585, 0.045);
      boot.castShadow = true;
      pivot.add(boot);

      bodyPivot.add(pivot);
      return pivot;
    };
    const leftLegPivot = makeLeg(-0.105);
    const rightLegPivot = makeLeg(0.105);

    // 9-10. Arms + Hands / GK Gloves
    const makeArm = (xOffset: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(xOffset, 1.28, 0);

      const arm = new THREE.Mesh(this.armGeo, sleeveMat);
      arm.position.y = -0.21;
      arm.castShadow = true;
      pivot.add(arm);

      const hand = new THREE.Mesh(this.handGeo, isGoalkeeper ? this.sharedGloveMat : skinMat);
      hand.position.y = -0.44;
      pivot.add(hand);

      bodyPivot.add(pivot);
      return pivot;
    };
    const leftArmPivot = makeArm(-0.265);
    const rightArmPivot = makeArm(0.265);

    return {
      root,
      bodyPivot,
      leftLegPivot,
      rightLegPivot,
      leftArmPivot,
      rightArmPivot,
      shadowMesh,
      activeRing,
      passTargetRing,
    };
  }

  updateTeamKitColor(team: 0 | 1, cssHex: string) {
    const numericHex = parseInt(cssHex.replace('#', ''), 16);
    if (Number.isNaN(numericHex)) return;

    const accentHex = TEAM_CONFIGS[team].accentHex;
    for (const entry of this.teamKits[team]) {
      if (entry.isGoalkeeper) continue; // Keep GK distinct
      const oldMap = entry.jerseyMat.map;
      const newMap = createJerseyNumberTexture(numericHex, accentHex, entry.number);
      entry.jerseyMat.map = newMap;
      entry.jerseyMat.needsUpdate = true;
      if (oldMap) oldMap.dispose();
      this.disposables.push(newMap);

      entry.sleeveMat.color.setHex(numericHex);
    }
  }

  attachGlbTemplateToRig(
    rig: PlayerRigParts,
    template: LoadedGlbPlayerTemplate,
    team: 0 | 1,
    customKitHex?: string
  ) {
    if (rig.glbRoot) {
      rig.root.remove(rig.glbRoot);
      rig.glbRoot = undefined;
    }
    if (rig.mixer) {
      rig.mixer.stopAllAction();
      rig.mixer = undefined;
    }

    const tintHex = customKitHex
      ? parseInt(customKitHex.replace('#', ''), 16)
      : TEAM_CONFIGS[team].jerseyHex;
    const inst = instantiateGlbPlayer(template, tintHex);
    rig.bodyPivot.visible = false;
    rig.glbRoot = inst.root;
    rig.mixer = inst.mixer;
    rig.idleAction = inst.idleAction;
    rig.runAction = inst.runAction;
    rig.root.add(inst.root);
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
  }
}

export interface MatchBallVisual {
  group: THREE.Group;
  sphere: THREE.Object3D;
  shadow: THREE.Mesh;
  replaceWithGlb: (glbBall: THREE.Object3D) => void;
  dispose: () => void;
}

export function createMatchBallVisual(): MatchBallVisual {
  const group = new THREE.Group();

  const ballTex = createSoccerBallTexture();
  const ballGeo = new THREE.SphereGeometry(PITCH.BALL_RADIUS, 28, 22);
  const ballMat = new THREE.MeshStandardMaterial({
    map: ballTex,
    roughness: 0.38,
    metalness: 0.08,
  });

  const defaultSphere = new THREE.Mesh(ballGeo, ballMat);
  defaultSphere.castShadow = true;
  group.add(defaultSphere);

  const shadowTex = createContactShadowTexture();
  const shadowGeo = new THREE.PlaneGeometry(0.7, 0.7);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.022;
  group.add(shadow);

  const visual: MatchBallVisual = {
    group,
    sphere: defaultSphere,
    shadow,
    replaceWithGlb: (glbBall: THREE.Object3D) => {
      group.remove(visual.sphere);
      visual.sphere = glbBall;
      group.add(glbBall);
    },
    dispose: () => {
      ballTex.dispose();
      ballGeo.dispose();
      ballMat.dispose();
      shadowTex.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
    },
  };

  return visual;
}
