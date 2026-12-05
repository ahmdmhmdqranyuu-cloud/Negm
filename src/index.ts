import * as xb from 'xrblocks';
import { detectSoftwareWebGL, NajmPitchScene } from './game/NajmPitchScene.ts';
import { GameShell } from './ui/GameShell.ts';

document.addEventListener('DOMContentLoaded', async () => {
  const rootEl = document.getElementById('root')!;
  const isSoftwareGl = detectSoftwareWebGL();

  let sceneScript: NajmPitchScene | null = null;

  const shell = new GameShell(rootEl, {
    onStartMatch: () => sceneScript?.startMatch(),
    onTogglePause: () => sceneScript?.togglePause(),
    onSetCameraMode: (mode) => sceneScript?.setCameraMode(mode),
    onStopReplay: () => sceneScript?.stopReplay(),
    onSetPreset: (preset) => sceneScript?.applyGraphicsPreset(preset),
    onToggleMute: () => sceneScript?.toggleAudioMute() ?? false,
    onUpdateSettings: (partial) => sceneScript?.updateControlSettings(partial),
    onSetTeamKitColor: (team, cssHex) => sceneScript?.setTeamKitColor(team, cssHex),
    onImportPlayerGlb: (file) => sceneScript!.importPlayerGlb(file),
    onImportBallGlb: (file) => sceneScript!.importBallGlb(file),
    onExportPlayerGlb: () => sceneScript!.exportPlayerGlb(),
  });

  sceneScript = new NajmPitchScene(
    isSoftwareGl,
    () => shell.sampleInput(),
    (snapshot) => shell.updateHud(snapshot)
  );

  const options = new xb.Options();
  options.antialias = !isSoftwareGl;
  options.xrButton.enabled = false;
  options.enableSimulator = false;
  options.reticles.enabled = false;
  options.setAppTitle('NAJM ALMALAEB');
  options.setAppDescription('3D Football Simulation & Unity 6 Phase 1 Architecture');

  xb.add(sceneScript);
  await xb.init(options);
});
