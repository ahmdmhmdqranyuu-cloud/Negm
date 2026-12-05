import * as THREE from 'three';
import { PITCH, TEAM_CONFIGS } from './constants.ts';
import {
  createAdBoardTexture,
  createGoalNetTexture,
  createPitchTurfTexture,
} from './textures.ts';

export interface StadiumResources {
  root: THREE.Group;
  crowdMesh: THREE.InstancedMesh;
  crowdTotalCount: number;
  crowdBaseMatrices: THREE.Matrix4[];
  flags: THREE.Mesh[];
  updateVisuals: (elapsed: number, excitement: number, visibleRatio: number) => void;
  dispose: () => void;
}

export function buildStadiumEnvironment(maxAnisotropy: number): StadiumResources {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Extended outer stadium ground plane (no floating rectangular void)
  const outerGroundGeo = new THREE.PlaneGeometry(420, 420);
  const outerGroundMat = new THREE.MeshStandardMaterial({
    color: 0x0b1320,
    roughness: 0.94,
    metalness: 0.04,
  });
  const outerGround = new THREE.Mesh(outerGroundGeo, outerGroundMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.04;
  outerGround.receiveShadow = true;
  root.add(outerGround);
  disposables.push(outerGroundGeo, outerGroundMat);

  // 2. Pitch track apron (dark slate-emerald track surrounding turf)
  const apronGeo = new THREE.PlaneGeometry(PITCH.LENGTH + 18, PITCH.WIDTH + 16);
  const apronMat = new THREE.MeshStandardMaterial({
    color: 0x16312a,
    roughness: 0.88,
    metalness: 0.05,
  });
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.015;
  apron.receiveShadow = true;
  root.add(apron);
  disposables.push(apronGeo, apronMat);

  // 3. Procedural striped stadium turf + chalk markings
  const turfTex = createPitchTurfTexture(maxAnisotropy);
  // Texture has padX=110/2048 and padY=85/1344 around field; map cleanly onto expanded mesh
  const pitchMeshW = PITCH.LENGTH * (2048 / (2048 - 220));
  const pitchMeshH = PITCH.WIDTH * (1344 / (1344 - 170));
  const pitchGeo = new THREE.PlaneGeometry(pitchMeshW, pitchMeshH);
  const pitchMat = new THREE.MeshStandardMaterial({
    map: turfTex,
    roughness: 0.86,
    metalness: 0.02,
  });
  const pitchMesh = new THREE.Mesh(pitchGeo, pitchMat);
  pitchMesh.rotation.x = -Math.PI / 2;
  pitchMesh.position.y = 0;
  pitchMesh.receiveShadow = true;
  root.add(pitchMesh);
  disposables.push(turfTex, pitchGeo, pitchMat);

  // 4. Multi-part 3D Goals at X = -HALF_LENGTH and +HALF_LENGTH
  const postMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.28,
    metalness: 0.38,
  });
  const netTex = createGoalNetTexture();
  const netMat = new THREE.MeshStandardMaterial({
    map: netTex,
    transparent: true,
    opacity: 0.8,
    side: THREE.DoubleSide,
    roughness: 0.8,
    depthWrite: false,
  });
  disposables.push(postMat, netTex, netMat);

  const postGeo = new THREE.CylinderGeometry(0.065, 0.065, PITCH.GOAL_HEIGHT, 12);
  const crossbarGeo = new THREE.CylinderGeometry(0.065, 0.065, PITCH.GOAL_WIDTH + 0.13, 12);
  const stanchionGeo = new THREE.CylinderGeometry(0.04, 0.04, PITCH.GOAL_DEPTH, 8);
  const netBackGeo = new THREE.PlaneGeometry(PITCH.GOAL_WIDTH, PITCH.GOAL_HEIGHT);
  const netSideGeo = new THREE.PlaneGeometry(PITCH.GOAL_DEPTH, PITCH.GOAL_HEIGHT);
  const netTopGeo = new THREE.PlaneGeometry(PITCH.GOAL_DEPTH, PITCH.GOAL_WIDTH);
  disposables.push(postGeo, crossbarGeo, stanchionGeo, netBackGeo, netSideGeo, netTopGeo);

  const buildGoal = (sign: -1 | 1) => {
    const goalGroup = new THREE.Group();
    const xLine = sign * PITCH.HALF_LENGTH;
    const xBack = xLine + sign * PITCH.GOAL_DEPTH;

    const leftPost = new THREE.Mesh(postGeo, postMat);
    leftPost.position.set(xLine, PITCH.GOAL_HEIGHT / 2, -PITCH.GOAL_HALF_WIDTH);
    leftPost.castShadow = true;

    const rightPost = new THREE.Mesh(postGeo, postMat);
    rightPost.position.set(xLine, PITCH.GOAL_HEIGHT / 2, PITCH.GOAL_HALF_WIDTH);
    rightPost.castShadow = true;

    const crossbar = new THREE.Mesh(crossbarGeo, postMat);
    crossbar.rotation.x = Math.PI / 2;
    crossbar.position.set(xLine, PITCH.GOAL_HEIGHT, 0);
    crossbar.castShadow = true;

    // Back ground frame
    const backBar = new THREE.Mesh(crossbarGeo, postMat);
    backBar.rotation.x = Math.PI / 2;
    backBar.position.set(xBack, 0.04, 0);

    const topSupportL = new THREE.Mesh(stanchionGeo, postMat);
    topSupportL.rotation.z = Math.PI / 2;
    topSupportL.position.set((xLine + xBack) / 2, PITCH.GOAL_HEIGHT, -PITCH.GOAL_HALF_WIDTH);

    const topSupportR = new THREE.Mesh(stanchionGeo, postMat);
    topSupportR.rotation.z = Math.PI / 2;
    topSupportR.position.set((xLine + xBack) / 2, PITCH.GOAL_HEIGHT, PITCH.GOAL_HALF_WIDTH);

    // Nets
    const backNet = new THREE.Mesh(netBackGeo, netMat);
    backNet.rotation.y = Math.PI / 2;
    backNet.position.set(xBack, PITCH.GOAL_HEIGHT / 2, 0);

    const leftNet = new THREE.Mesh(netSideGeo, netMat);
    leftNet.position.set((xLine + xBack) / 2, PITCH.GOAL_HEIGHT / 2, -PITCH.GOAL_HALF_WIDTH);

    const rightNet = new THREE.Mesh(netSideGeo, netMat);
    rightNet.position.set((xLine + xBack) / 2, PITCH.GOAL_HEIGHT / 2, PITCH.GOAL_HALF_WIDTH);

    const topNet = new THREE.Mesh(netTopGeo, netMat);
    topNet.rotation.x = -Math.PI / 2;
    topNet.position.set((xLine + xBack) / 2, PITCH.GOAL_HEIGHT, 0);

    goalGroup.add(
      leftPost,
      rightPost,
      crossbar,
      backBar,
      topSupportL,
      topSupportR,
      backNet,
      leftNet,
      rightNet,
      topNet
    );
    root.add(goalGroup);
  };
  buildGoal(-1);
  buildGoal(1);

  // 5. Corner flags
  const flagPoleGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.45, 8);
  const flagPoleMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.4 });
  const flagClothGeo = new THREE.PlaneGeometry(0.45, 0.3, 4, 1);
  const flagClothMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    side: THREE.DoubleSide,
    roughness: 0.7,
  });
  disposables.push(flagPoleGeo, flagPoleMat, flagClothGeo, flagClothMat);
  const flags: THREE.Mesh[] = [];

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pole = new THREE.Mesh(flagPoleGeo, flagPoleMat);
      pole.position.set(sx * PITCH.HALF_LENGTH, 0.725, sz * PITCH.HALF_WIDTH);
      root.add(pole);

      const cloth = new THREE.Mesh(flagClothGeo, flagClothMat);
      cloth.position.set(sx * PITCH.HALF_LENGTH + 0.22, 1.32, sz * PITCH.HALF_WIDTH);
      root.add(cloth);
      flags.push(cloth);
    }
  }

  // 6. Perimeter LED Sponsor Boards
  const adSpecs = [
    { text: 'NAJM ALMALAEB · نجم الملاعب', bg: '#064e3b', accent: '#facc15' },
    { text: 'UNITY 6 URP · PHASE 1 SPEC', bg: '#0f172a', accent: '#38bdf8' },
    { text: 'PRO BROADCAST 11v11', bg: '#1e1b4b', accent: '#f43f5e' },
  ];
  const adMats = adSpecs.map((spec) => {
    const tex = createAdBoardTexture(spec.text, spec.bg, spec.accent);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.5,
      emissive: new THREE.Color(spec.bg),
      emissiveIntensity: 0.35,
    });
    disposables.push(tex, mat);
    return mat;
  });

  const adBoardGeo = new THREE.BoxGeometry(10.5, 1.05, 0.25);
  disposables.push(adBoardGeo);
  for (let i = 0; i < 9; i++) {
    const x = -44 + i * 11;
    const mat = adMats[i % adMats.length];
    const northBoard = new THREE.Mesh(adBoardGeo, mat);
    northBoard.position.set(x, 0.52, -PITCH.HALF_WIDTH - 4.2);
    root.add(northBoard);

    const southBoard = new THREE.Mesh(adBoardGeo, mat);
    southBoard.position.set(x, 0.52, PITCH.HALF_WIDTH + 4.2);
    root.add(southBoard);
  }

  // 7. Tiered Stadium Bowl Stands & Floodlight Towers
  const standConcreteMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.88,
    metalness: 0.12,
  });
  const standTrimMat = new THREE.MeshStandardMaterial({
    color: 0x0f766e,
    roughness: 0.55,
    metalness: 0.35,
  });
  disposables.push(standConcreteMat, standTrimMat);

  const addStandBank = (w: number, d: number, h: number, x: number, z: number, rotY = 0) => {
    const group = new THREE.Group();
    const baseGeo = new THREE.BoxGeometry(w, h, d);
    const roofGeo = new THREE.BoxGeometry(w, 0.6, d * 0.72);
    disposables.push(baseGeo, roofGeo);

    const base = new THREE.Mesh(baseGeo, standConcreteMat);
    base.position.y = h / 2;
    base.receiveShadow = true;

    const roof = new THREE.Mesh(roofGeo, standTrimMat);
    roof.position.set(0, h + 4.5, -d * 0.14);

    group.add(base, roof);
    group.position.set(x, 0, z);
    group.rotation.y = rotY;
    root.add(group);
  };

  // North, West, East stands (South side kept low so broadcast camera at +Z never gets occluded!)
  addStandBank(122, 16, 11, 0, -PITCH.HALF_WIDTH - 16, 0);
  addStandBank(82, 16, 11, -PITCH.HALF_LENGTH - 16, 0, Math.PI / 2);
  addStandBank(82, 16, 11, PITCH.HALF_LENGTH + 16, 0, -Math.PI / 2);

  // Low front-row South terrace
  const southWallGeo = new THREE.BoxGeometry(122, 2.2, 6);
  const southWall = new THREE.Mesh(southWallGeo, standConcreteMat);
  southWall.position.set(0, 1.1, PITCH.HALF_WIDTH + 10.5);
  root.add(southWall);
  disposables.push(southWallGeo);

  // 4 Floodlight Towers
  const mastGeo = new THREE.CylinderGeometry(0.45, 0.72, 28, 8);
  const mastMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.72, roughness: 0.35 });
  const lampHeadGeo = new THREE.BoxGeometry(5.6, 2.4, 0.9);
  const lampFaceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff7ed,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  disposables.push(mastGeo, mastMat, lampHeadGeo, lampFaceMat);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const tower = new THREE.Group();
      const tx = sx * (PITCH.HALF_LENGTH + 16);
      const tz = sz * (PITCH.HALF_WIDTH + 16);

      const mast = new THREE.Mesh(mastGeo, mastMat);
      mast.position.y = 14;
      tower.add(mast);

      const head = new THREE.Mesh(lampHeadGeo, lampFaceMat);
      head.position.y = 28.4;
      head.lookAt(-tx, 0, -tz);
      tower.add(head);

      tower.position.set(tx, 0, tz);
      root.add(tower);
    }
  }

  // 8. Instanced Stadium Crowd (placed in North, West, East stands)
  const crowdGeo = new THREE.CapsuleGeometry(0.24, 0.48, 4, 6);
  const crowdMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.05,
  });
  disposables.push(crowdGeo, crowdMat);

  const crowdPositions: Array<{ pos: THREE.Vector3; color: THREE.Color }> = [];
  const palette = [
    new THREE.Color(TEAM_CONFIGS[0].jerseyHex),
    new THREE.Color(TEAM_CONFIGS[0].accentHex),
    new THREE.Color(TEAM_CONFIGS[1].jerseyHex),
    new THREE.Color(0xe2e8f0),
    new THREE.Color(0x38bdf8),
    new THREE.Color(0x94a3b8),
  ];

  // North Stand spectators
  for (let row = 0; row < 5; row++) {
    for (let x = -54; x <= 54; x += 2.2) {
      crowdPositions.push({
        pos: new THREE.Vector3(x + (Math.random() - 0.5) * 0.6, 3.2 + row * 1.6, -PITCH.HALF_WIDTH - 10 - row * 1.8),
        color: palette[Math.floor(Math.random() * palette.length)],
      });
    }
  }
  // West & East End spectators
  for (const sx of [-1, 1]) {
    for (let row = 0; row < 4; row++) {
      for (let z = -30; z <= 30; z += 2.4) {
        crowdPositions.push({
          pos: new THREE.Vector3(sx * (PITCH.HALF_LENGTH + 10 + row * 1.8), 3.2 + row * 1.6, z),
          color: palette[Math.floor(Math.random() * palette.length)],
        });
      }
    }
  }

  const crowdTotalCount = crowdPositions.length;
  const crowdMesh = new THREE.InstancedMesh(crowdGeo, crowdMat, crowdTotalCount);
  const dummy = new THREE.Object3D();
  const crowdBaseMatrices: THREE.Matrix4[] = [];

  for (let i = 0; i < crowdTotalCount; i++) {
    dummy.position.copy(crowdPositions[i].pos);
    const s = 0.88 + Math.random() * 0.24;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    crowdMesh.setMatrixAt(i, dummy.matrix);
    crowdMesh.setColorAt(i, crowdPositions[i].color);
    crowdBaseMatrices.push(dummy.matrix.clone());
  }
  crowdMesh.instanceMatrix.needsUpdate = true;
  if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
  crowdMesh.computeBoundingSphere();
  root.add(crowdMesh);

  const _pos = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _scale = new THREE.Vector3();
  const _mat = new THREE.Matrix4();

  const updateVisuals = (elapsed: number, excitement: number, visibleRatio: number) => {
    // Flutter corner flags
    for (let i = 0; i < flags.length; i++) {
      flags[i].rotation.y = Math.sin(elapsed * 4.5 + i) * 0.28;
    }

    // Crowd cheering wave & density scaling by preset
    const activeCount = Math.floor(crowdTotalCount * visibleRatio);
    crowdMesh.count = activeCount;
    if (excitement > 0.02) {
      for (let i = 0; i < activeCount; i++) {
        crowdBaseMatrices[i].decompose(_pos, _quat, _scale);
        _pos.y += Math.abs(Math.sin(elapsed * 8 + i * 0.7)) * 0.45 * excitement;
        _mat.compose(_pos, _quat, _scale);
        crowdMesh.setMatrixAt(i, _mat);
      }
      crowdMesh.instanceMatrix.needsUpdate = true;
    }
  };

  return {
    root,
    crowdMesh,
    crowdTotalCount,
    crowdBaseMatrices,
    flags,
    updateVisuals,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
