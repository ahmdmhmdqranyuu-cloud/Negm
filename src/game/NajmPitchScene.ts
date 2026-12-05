import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as xb from 'xrblocks';
import { QUALITY_SETTINGS } from './constants.ts';
import { StadiumAudioSynth } from './audio.ts';
import {
  exportObjectAsGlb,
  loadBallGlbFromFile,
  loadPlayerGlbFromFile,
} from './glbPipeline.ts';
import { FootballMatchEngine } from './simulation.ts';
import { buildStadiumEnvironment, StadiumResources } from './stadium.ts';
import {
  BroadcastCameraMode,
  ControlSettings,
  GraphicsPreset,
  MatchHudSnapshot,
  TouchControlState,
} from './types.ts';

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class NajmPitchScene extends xb.Script {
  private isSoftwareGl: boolean;
  private audio = new StadiumAudioSynth();
  private engine: FootballMatchEngine;
  private stadium: StadiumResources | null = null;
  private keyLight: THREE.DirectionalLight | null = null;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private currentPreset: GraphicsPreset = 'MEDIUM';
  private lastTickTime = 0;
  private startTime = 0;

  private getInputState: () => TouchControlState;
  private onHudSnapshot: (snapshot: MatchHudSnapshot) => void;

  constructor(
    isSoftwareGl: boolean,
    getInputState: () => TouchControlState,
    onHudSnapshot: (snapshot: MatchHudSnapshot) => void
  ) {
    super();
    this.isSoftwareGl = isSoftwareGl;
    this.getInputState = getInputState;
    this.onHudSnapshot = onHudSnapshot;
    this.engine = new FootballMatchEngine(this.audio);
  }

  init() {
    const renderer = xb.core.renderer as THREE.WebGLRenderer;
    const scene = xb.core.scene;
    const camera = xb.core.camera as THREE.PerspectiveCamera;

    // Color pipeline & studio environment IBL
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const pmrem = new THREE.PMREMGenerator(renderer);
    this.envRenderTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = this.envRenderTarget.texture;
    pmrem.dispose();

    // Horizon-matched night stadium sky & fog
    const skyColor = 0x07111e;
    scene.background = new THREE.Color(skyColor);
    scene.fog = new THREE.FogExp2(skyColor, 0.0046);

    camera.near = 0.5;
    camera.far = 360;
    camera.updateProjectionMatrix();

    // Warm/cool 3-point stadium lighting rig
    const hemi = new THREE.HemisphereLight(0x8bb8ff, 0x163826, 1.35);
    this.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1d6, 2.3);
    key.position.set(32, 48, 28);
    key.castShadow = !this.isSoftwareGl;
    key.shadow.camera.left = -58;
    key.shadow.camera.right = 58;
    key.shadow.camera.top = 42;
    key.shadow.camera.bottom = -42;
    key.shadow.camera.near = 10;
    key.shadow.camera.far = 150;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    this.keyLight = key;
    this.add(key);

    const rim = new THREE.DirectionalLight(0x93c5fd, 0.9);
    rim.position.set(-40, 26, -34);
    this.add(rim);

    // Build stadium + 22 articulated footballers
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    this.stadium = buildStadiumEnvironment(maxAniso);
    this.add(this.stadium.root);
    this.add(this.engine.root);

    this.applyGraphicsPreset('MEDIUM');
    this.startTime = performance.now() / 1000;
    this.lastTickTime = this.startTime;
  }

  applyGraphicsPreset(preset: GraphicsPreset) {
    this.currentPreset = preset;
    this.engine.setGraphicsPreset(preset);

    const cfg = QUALITY_SETTINGS[preset];
    const renderer = xb.core.renderer as THREE.WebGLRenderer | undefined;
    if (renderer) {
      renderer.setPixelRatio(
        this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, cfg.pixelRatioCap)
      );
      renderer.shadowMap.enabled = !this.isSoftwareGl && cfg.shadowsEnabled;
    }

    if (this.keyLight) {
      this.keyLight.castShadow = !this.isSoftwareGl && cfg.shadowsEnabled;
      if (this.keyLight.shadow.mapSize.width !== cfg.shadowMapSize) {
        this.keyLight.shadow.mapSize.set(cfg.shadowMapSize, cfg.shadowMapSize);
        this.keyLight.shadow.map?.dispose();
        this.keyLight.shadow.map = null;
      }
    }
  }

  startMatch() {
    this.engine.startNewMatch();
  }

  togglePause() {
    this.engine.togglePause();
  }

  setCameraMode(mode: BroadcastCameraMode) {
    this.engine.setCameraMode(mode);
  }

  stopReplay() {
    this.engine.stopInstantReplay();
  }

  updateControlSettings(partial: Partial<ControlSettings>) {
    this.engine.updateSettings(partial);
  }

  setTeamKitColor(team: 0 | 1, cssHex: string) {
    this.engine.setTeamKitColor(team, cssHex);
  }

  async importPlayerGlb(file: File): Promise<string> {
    const template = await loadPlayerGlbFromFile(file);
    this.engine.applyPlayerGlbTemplate(template);
    return template.filename;
  }

  async importBallGlb(file: File): Promise<string> {
    const ballObj = await loadBallGlbFromFile(file);
    this.engine.applyBallGlb(ballObj);
    return file.name;
  }

  async exportPlayerGlb(): Promise<void> {
    await exportObjectAsGlb(this.engine.getSamplePlayerObject(), 'najm_footballer_rig.glb');
  }

  toggleAudioMute(): boolean {
    return this.audio.toggleMute();
  }

  get audioMuted(): boolean {
    return this.audio.isMuted;
  }

  update() {
    const now = performance.now() / 1000;
    const rawDt = Math.max(0.001, now - this.lastTickTime);
    this.lastTickTime = now;
    const elapsed = now - this.startTime;

    const camera = xb.core.camera as THREE.PerspectiveCamera;
    const input = this.getInputState();

    this.engine.step(rawDt, elapsed, input, camera);

    if (this.stadium) {
      const ratio = QUALITY_SETTINGS[this.currentPreset].crowdVisibleRatio;
      this.stadium.updateVisuals(elapsed, this.engine.currentExcitement, ratio);
    }

    this.onHudSnapshot(this.engine.getHudSnapshot(input));
  }

  dispose() {
    this.engine.dispose();
    this.stadium?.dispose();
    this.envRenderTarget?.dispose();
    this.audio.dispose();
  }
}
