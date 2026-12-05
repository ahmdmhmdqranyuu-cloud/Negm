import { UNITY_FILE_PREVIEWS, UNITY_PHASE1_SECTIONS } from '../data/unityPhase1Catalog.ts';
import {
  BroadcastCameraMode,
  ControlSettings,
  FormationId,
  GraphicsPreset,
  MatchHudSnapshot,
  TacticalOverlayData,
  TouchControlState,
} from '../game/types.ts';

export interface ShellCallbacks {
  onStartMatch: () => void;
  onTogglePause: () => void;
  onSetCameraMode: (mode: BroadcastCameraMode) => void;
  onStopReplay: () => void;
  onSetPreset: (preset: GraphicsPreset) => void;
  onToggleMute: () => boolean;
  onUpdateSettings: (partial: Partial<ControlSettings>) => void;
  onSetTeamKitColor: (team: 0 | 1, cssHex: string) => void;
  onImportPlayerGlb: (file: File) => Promise<string>;
  onImportBallGlb: (file: File) => Promise<string>;
  onExportPlayerGlb: () => Promise<void>;
}

export class GameShell {
  private root: HTMLElement;
  private callbacks: ShellCallbacks;

  private heldKeys = new Set<string>();
  private joyPointerId: number | null = null;
  private joyX = 0;
  private joyY = 0;

  private sprintHeld = false;
  private jockeyHeld = false;
  private circleHeld = false;
  private circleCharge = 0;
  private lastFrameTime = performance.now();

  private pendingCross = false;
  private pendingTriangle = false;
  private pendingSquare = false;
  private pendingCircleRelease = false;
  private pendingSwitch = false;

  private sensitivity = 1.0;
  private buttonScale = 1.0;

  // DOM refs
  private titleScreen!: HTMLElement;
  private hudLayer!: HTMLElement;
  private pauseModal!: HTMLElement;
  private settingsPanel!: HTMLElement;
  private unityModal!: HTMLElement;

  private homeScoreEl!: HTMLElement;
  private awayScoreEl!: HTMLElement;
  private clockEl!: HTMLElement;
  private halfEl!: HTMLElement;
  private playerTagEl!: HTMLElement;
  private staminaFillEl!: HTMLElement;
  private shotChargeBarEl!: HTMLElement;
  private shotChargeFillEl!: HTMLElement;
  private bannerEl!: HTMLElement;
  private offsideBadgeEl!: HTMLElement;
  private camBtnEl!: HTMLButtonElement;
  private qualityBtnEl!: HTMLButtonElement;
  private audioBtnEl!: HTMLButtonElement;
  private replayBtnEl!: HTMLButtonElement;

  private joyZoneEl!: HTMLElement;
  private joyKnobEl!: HTMLElement;
  private actionPadEl!: HTMLElement;

  private triSubEl!: HTMLElement;
  private cirSubEl!: HTMLElement;
  private croSubEl!: HTMLElement;
  private squSubEl!: HTMLElement;

  private lastPossessingTeam: 0 | 1 | -1 = -1;
  private settingsOpen = false;

  private overlayRootEl!: HTMLElement;
  private shotPowerValueEl!: HTMLElement;
  private tacticalOverlayEl!: HTMLElement;
  private tacFormationEl!: HTMLElement;
  private tacPitchEl!: HTMLElement;
  private tacPlayersEl!: HTMLElement;
  private tacVectorsEl!: HTMLElement;
  private tacBallEl!: HTMLElement;
  private homeDotEls: HTMLElement[] = [];
  private awayDotEls: HTMLElement[] = [];
  private homeVectorEls: HTMLElement[] = [];
  private tacInitialized = false;

  private simulatedShotActive = false;
  private simulatedShotTimer: number | null = null;

  constructor(container: HTMLElement, callbacks: ShellCallbacks) {
    this.root = container;
    this.callbacks = callbacks;
    this.renderShell();
    this.bindInputEvents();
  }

  private renderShell() {
    this.root.innerHTML = `
      <div class="najm-overlay">
        <!-- TITLE SCREEN -->
        <section class="najm-title-screen" id="najmTitleScreen">
          <div class="najm-title-card">
            <div class="najm-crest-row">
              <svg class="najm-crest-svg" viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
                <polygon points="32,3 58,17 58,47 32,61 6,47 6,17" fill="#064e3b" stroke="#facc15" stroke-width="2.5"/>
                <polygon points="32,12 37.5,24 50,25.5 40.5,34 43,47 32,40.5 21,47 23.5,34 14,25.5 26.5,24" fill="#facc15"/>
              </svg>
              <div>
                <div class="najm-title-ar">نجم الملاعب</div>
                <h1 class="najm-title-en">NAJM ALMALAEB</h1>
              </div>
            </div>
            <p class="najm-subtitle">
              3D Football Simulation · Phase 1 WebGL Broadcast Prototype &amp; Unity 6 URP Architecture
            </p>
            <div class="najm-title-actions">
              <button type="button" class="najm-btn-primary" id="btnStartMatch">
                KICK OFF MATCH (11v11)
              </button>
              <button type="button" class="najm-btn-secondary" id="btnOpenUnitySpec">
                UNITY 6 C# PHASE 1 SPEC &amp; AUDIT
              </button>
            </div>
            <div class="najm-hint-line">
              Left Stick / WASD Move · △ Through / GK Rush · ○ Shoot / Slide · ✕ Pass / Press · □ Cross · L1 Switch · R1 Sprint
            </div>
          </div>
        </section>

        <!-- IN-MATCH BROADCAST HUD -->
        <section class="najm-hud hidden" id="najmHud">
          <div class="najm-top-bar">
            <!-- Broadcast Scorebug -->
            <div class="najm-scorebug">
              <div class="najm-sb-row">
                <span class="najm-team-pill home">NAJ</span>
                <span class="najm-score-num" id="hudHomeScore">0</span>
                <span class="najm-score-sep">-</span>
                <span class="najm-score-num" id="hudAwayScore">0</span>
                <span class="najm-team-pill away">SHM</span>
                <span class="najm-clock" id="hudClock">00:00</span>
                <span class="najm-half-tag" id="hudHalf">1H</span>
              </div>
              <div class="najm-player-strip">
                <span class="najm-player-name" id="hudPlayerTag">#10 N. Al-Tariq</span>
                <div class="najm-stamina-track">
                  <div class="najm-stamina-fill" id="hudStaminaFill"></div>
                </div>
                <span class="najm-offside-badge hidden" id="hudOffsideBadge">OFFSIDE</span>
              </div>
            </div>

            <!-- Compact Top-Right Utility Controls -->
            <div class="najm-utility-dock">
              <button type="button" class="najm-chip-btn" id="btnSimPowerShot" title="Simulate Power-Up Shot Hold">PWR HOLD</button>
              <button type="button" class="najm-chip-btn" id="btnReplay">REPLAY</button>
              <button type="button" class="najm-chip-btn" id="btnCamMode">CAM: TV</button>
              <button type="button" class="najm-chip-btn" id="btnQuality">MED</button>
              <button type="button" class="najm-chip-btn" id="btnAudio">AUDIO</button>
              <button type="button" class="najm-chip-btn" id="btnHudUnity">UNITY C#</button>
              <button type="button" class="najm-chip-btn" id="btnSettings">TUNE</button>
              <button type="button" class="najm-chip-btn" id="btnPause">PAUSE</button>
            </div>
          </div>

          <!-- Center Event Banner (Kickoff / Goal / Save / Throw-in) -->
          <div class="najm-banner hidden" id="hudBanner">KICK OFF</div>

          <!-- Real-Time Tactical Formation & Movement Overlay -->
          <div class="najm-tactical-overlay" id="hudTacticalOverlay" aria-label="Real-Time Tactical Overlay">
            <div class="najm-tac-header">
              <span>TACTICAL RADAR</span>
              <span class="najm-tac-form-tag" id="hudTacFormation">4-3-3</span>
            </div>
            <div class="najm-tac-pitch" id="hudTacPitch">
              <div class="najm-tac-midline"></div>
              <div class="najm-tac-circle"></div>
              <div class="najm-tac-box left"></div>
              <div class="najm-tac-box right"></div>
              <div class="najm-tac-vectors" id="hudTacVectors"></div>
              <div class="najm-tac-players" id="hudTacPlayers"></div>
              <div class="najm-tac-ball" id="hudTacBall"></div>
            </div>
          </div>

          <!-- Shot Power Meter (CSS Keyframe Animated on Hold) -->
          <div class="najm-shot-meter hidden" id="hudShotMeter">
            <div class="najm-shot-head">
              <span class="najm-shot-label">SHOT POWER</span>
              <span class="najm-shot-val" id="hudShotVal">0%</span>
            </div>
            <div class="najm-shot-track"><div class="najm-shot-fill" id="hudShotFill"></div></div>
          </div>

          <!-- Collapsible Camera, Team Colors, Tactical & GLB Realism Drawer -->
          <div class="najm-settings-drawer hidden" id="najmSettingsDrawer">
            <div class="najm-drawer-title">BROADCAST CAMERA &amp; TOUCH TUNING</div>
            <label class="najm-slider-row">
              <span>Camera Height</span>
              <input type="range" id="rngCamHeight" min="13" max="25" step="0.5" value="18.5" />
            </label>
            <label class="najm-slider-row">
              <span>Camera Zoom (FOV)</span>
              <input type="range" id="rngCamFov" min="28" max="46" step="1" value="36" />
            </label>
            <label class="najm-slider-row">
              <span>Stick Sensitivity</span>
              <input type="range" id="rngJoySens" min="0.6" max="1.5" step="0.05" value="1.0" />
            </label>
            <label class="najm-slider-row">
              <span>Button Size</span>
              <input type="range" id="rngBtnScale" min="0.8" max="1.25" step="0.05" value="1.0" />
            </label>
            <div class="najm-formation-row">
              <span>Formation</span>
              <button type="button" class="najm-chip-btn" id="btnForm433">4-3-3</button>
              <button type="button" class="najm-chip-btn" id="btnForm442">4-4-2</button>
            </div>
            <label class="najm-toggle-row">
              <span>Tactical Radar Overlay</span>
              <input type="checkbox" id="chkTacticalOverlay" checked />
            </label>

            <div class="najm-drawer-divider"></div>
            <div class="najm-drawer-title">TEAM KIT &amp; PILL COLOR PICKER</div>
            <div class="najm-color-grid">
              <div class="najm-color-group">
                <span class="najm-color-team">HOME (NAJ)</span>
                <div class="najm-color-inputs">
                  <label title="Home Pill & Kit BG">
                    <span>Kit</span>
                    <input type="color" id="clrHomeBg" value="#0d7a5f" />
                  </label>
                  <label title="Home Pill Text">
                    <span>Txt</span>
                    <input type="color" id="clrHomeFg" value="#fef08a" />
                  </label>
                </div>
              </div>
              <div class="najm-color-group">
                <span class="najm-color-team">AWAY (SHM)</span>
                <div class="najm-color-inputs">
                  <label title="Away Pill & Kit BG">
                    <span>Kit</span>
                    <input type="color" id="clrAwayBg" value="#c81e3a" />
                  </label>
                  <label title="Away Pill Text">
                    <span>Txt</span>
                    <input type="color" id="clrAwayFg" value="#f8fafc" />
                  </label>
                </div>
              </div>
            </div>
            <div class="najm-preset-row">
              <button type="button" class="najm-chip-btn najm-preset-chip" data-preset="derby">DERBY</button>
              <button type="button" class="najm-chip-btn najm-preset-chip" data-preset="royal">ROYAL</button>
              <button type="button" class="najm-chip-btn najm-preset-chip" data-preset="night">NIGHT</button>
            </div>

            <div class="najm-drawer-divider"></div>
            <div class="najm-drawer-title">3D GLB REALISM PIPELINE</div>
            <div class="najm-glb-actions">
              <input type="file" id="inpPlayerGlb" accept=".glb,.gltf" hidden />
              <input type="file" id="inpBallGlb" accept=".glb,.gltf" hidden />
              <button type="button" class="najm-chip-btn" id="btnImportPlayerGlb">IMPORT PLAYER .GLB</button>
              <button type="button" class="najm-chip-btn" id="btnImportBallGlb">IMPORT BALL .GLB</button>
              <button type="button" class="najm-chip-btn" id="btnExportPlayerGlb">EXPORT ATHLETE .GLB</button>
            </div>
            <div class="najm-glb-status" id="glbPipelineStatus">Active: Sculpted Lathe Athlete Rig</div>
          </div>

          <!-- LEFT: Circular 360-degree Analog Joystick (No D-Pad / No Arrows) -->
          <div class="najm-joy-zone" id="najmJoyZone" aria-label="360 Degree Analog Joystick">
            <div class="najm-joy-ring">
              <div class="najm-joy-knob" id="najmJoyKnob"></div>
            </div>
          </div>

          <!-- RIGHT: PlayStation-Inspired Geometric Pad + L1/R1/L2 -->
          <div class="najm-action-pad" id="najmActionPad">
            <div class="najm-shoulders">
              <button type="button" class="najm-shoulder-btn" id="btnL1">L1 · SWITCH</button>
              <button type="button" class="najm-shoulder-btn" id="btnL2">L2 · JOCKEY</button>
              <button type="button" class="najm-shoulder-btn" id="btnR1">R1 · SPRINT</button>
            </div>
            <div class="najm-diamond">
              <!-- Triangle (Top) -->
              <button type="button" class="najm-geo-btn geo-tri" id="btnTri" aria-label="Triangle: Through Ball or GK Rush">
                <svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true">
                  <polygon points="16,5 28,26 4,26" fill="none" stroke="#34d399" stroke-width="3" stroke-linejoin="round"/>
                </svg>
                <span class="najm-geo-sub" id="subTri">THROUGH</span>
              </button>
              <!-- Square (Left) -->
              <button type="button" class="najm-geo-btn geo-squ" id="btnSqu" aria-label="Square: Cross or Secondary Press">
                <svg viewBox="0 0 32 32" width="20" height="20" aria-hidden="true">
                  <rect x="6" y="6" width="20" height="20" rx="2" fill="none" stroke="#c084fc" stroke-width="3"/>
                </svg>
                <span class="najm-geo-sub" id="subSqu">CROSS</span>
              </button>
              <!-- Circle (Right) -->
              <button type="button" class="najm-geo-btn geo-cir" id="btnCir" aria-label="Circle: Shoot or Slide Tackle">
                <svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true">
                  <circle cx="16" cy="16" r="10.5" fill="none" stroke="#fb7185" stroke-width="3"/>
                </svg>
                <span class="najm-geo-sub" id="subCir">SHOOT</span>
              </button>
              <!-- Cross (Bottom) -->
              <button type="button" class="najm-geo-btn geo-cro" id="btnCro" aria-label="Cross: Ground Pass or Press">
                <svg viewBox="0 0 32 32" width="20" height="20" aria-hidden="true">
                  <line x1="7" y1="7" x2="25" y2="25" stroke="#38bdf8" stroke-width="3.2" stroke-linecap="round"/>
                  <line x1="25" y1="7" x2="7" y2="25" stroke="#38bdf8" stroke-width="3.2" stroke-linecap="round"/>
                </svg>
                <span class="najm-geo-sub" id="subCro">PASS</span>
              </button>
            </div>
          </div>
        </section>

        <!-- PAUSE / FULL TIME MODAL -->
        <section class="najm-modal hidden" id="najmPauseModal">
          <div class="najm-modal-card">
            <h2 id="pauseModalTitle">MATCH PAUSED</h2>
            <p id="pauseModalScore">NAJM FC 0 - 0 AL-SHAMS</p>
            <div class="najm-modal-actions">
              <button type="button" class="najm-btn-primary" id="btnResume">RESUME MATCH</button>
              <button type="button" class="najm-btn-secondary" id="btnRestart">RESTART MATCH</button>
              <button type="button" class="najm-btn-secondary" id="btnPauseUnity">UNITY 6 PHASE 1 SPEC</button>
            </div>
          </div>
        </section>

        <!-- UNITY 6 PHASE 1 ARCHITECTURE & C# SPEC MODAL -->
        <section class="najm-modal hidden" id="najmUnityModal">
          <div class="najm-unity-sheet">
            <div class="najm-unity-header">
              <div>
                <div class="najm-unity-kicker">NAJM ALMALAEB · PHASE 1 DELIVERABLE</div>
                <h2>Unity 6 URP C# Architecture &amp; Verified Environment Audit</h2>
              </div>
              <button type="button" class="najm-chip-btn" id="btnCloseUnity">CLOSE</button>
            </div>
            <div class="najm-unity-tabs">
              <button type="button" class="najm-tab-btn active" data-tab="spec">Spec &amp; Build Guide (9 Items)</button>
              <button type="button" class="najm-tab-btn" data-tab="files">C# Source Files (/unity/NajmAlmalaeb)</button>
            </div>
            <div class="najm-unity-body" id="najmUnityBody"></div>
          </div>
        </section>
      </div>
    `;

    // Bind refs
    this.overlayRootEl = this.root.querySelector('.najm-overlay')!;
    this.titleScreen = this.root.querySelector('#najmTitleScreen')!;
    this.hudLayer = this.root.querySelector('#najmHud')!;
    this.pauseModal = this.root.querySelector('#najmPauseModal')!;
    this.settingsPanel = this.root.querySelector('#najmSettingsDrawer')!;
    this.unityModal = this.root.querySelector('#najmUnityModal')!;

    this.homeScoreEl = this.root.querySelector('#hudHomeScore')!;
    this.awayScoreEl = this.root.querySelector('#hudAwayScore')!;
    this.clockEl = this.root.querySelector('#hudClock')!;
    this.halfEl = this.root.querySelector('#hudHalf')!;
    this.playerTagEl = this.root.querySelector('#hudPlayerTag')!;
    this.staminaFillEl = this.root.querySelector('#hudStaminaFill')!;
    this.shotChargeBarEl = this.root.querySelector('#hudShotMeter')!;
    this.shotChargeFillEl = this.root.querySelector('#hudShotFill')!;
    this.shotPowerValueEl = this.root.querySelector('#hudShotVal')!;
    this.bannerEl = this.root.querySelector('#hudBanner')!;
    this.offsideBadgeEl = this.root.querySelector('#hudOffsideBadge')!;

    this.tacticalOverlayEl = this.root.querySelector('#hudTacticalOverlay')!;
    this.tacFormationEl = this.root.querySelector('#hudTacFormation')!;
    this.tacPitchEl = this.root.querySelector('#hudTacPitch')!;
    this.tacPlayersEl = this.root.querySelector('#hudTacPlayers')!;
    this.tacVectorsEl = this.root.querySelector('#hudTacVectors')!;
    this.tacBallEl = this.root.querySelector('#hudTacBall')!;

    this.camBtnEl = this.root.querySelector('#btnCamMode')!;
    this.qualityBtnEl = this.root.querySelector('#btnQuality')!;
    this.audioBtnEl = this.root.querySelector('#btnAudio')!;
    this.replayBtnEl = this.root.querySelector('#btnReplay')!;

    this.joyZoneEl = this.root.querySelector('#najmJoyZone')!;
    this.joyKnobEl = this.root.querySelector('#najmJoyKnob')!;
    this.actionPadEl = this.root.querySelector('#najmActionPad')!;

    this.triSubEl = this.root.querySelector('#subTri')!;
    this.cirSubEl = this.root.querySelector('#subCir')!;
    this.croSubEl = this.root.querySelector('#subCro')!;
    this.squSubEl = this.root.querySelector('#subSqu')!;

    this.initTacticalNodes();
    this.renderUnityTab('spec');
  }

  private initTacticalNodes() {
    if (this.tacInitialized) return;
    this.tacInitialized = true;

    for (let i = 0; i < 11; i++) {
      const vec = document.createElement('div');
      vec.className = 'najm-tac-vector';
      this.tacVectorsEl.appendChild(vec);
      this.homeVectorEls.push(vec);

      const hDot = document.createElement('div');
      hDot.className = 'najm-tac-dot home';
      this.tacPlayersEl.appendChild(hDot);
      this.homeDotEls.push(hDot);

      const aDot = document.createElement('div');
      aDot.className = 'najm-tac-dot away';
      this.tacPlayersEl.appendChild(aDot);
      this.awayDotEls.push(aDot);
    }
  }

  private renderUnityTab(tab: 'spec' | 'files') {
    const body = this.root.querySelector('#najmUnityBody')!;
    if (tab === 'spec') {
      body.innerHTML = UNITY_PHASE1_SECTIONS.map(
        (sec) => `
          <article class="najm-spec-card">
            <div class="najm-spec-head">
              <h3>${sec.title}</h3>
              <span class="najm-spec-badge">${sec.badge}</span>
            </div>
            <pre class="najm-spec-text">${escapeHtml(sec.body)}</pre>
          </article>
        `
      ).join('');
    } else {
      body.innerHTML = UNITY_FILE_PREVIEWS.map(
        (file) => `
          <article class="najm-spec-card">
            <div class="najm-spec-head">
              <h3>${escapeHtml(file.path)}</h3>
              <span class="najm-spec-badge">${escapeHtml(file.module)}</span>
            </div>
            <p class="najm-file-summary">${escapeHtml(file.summary)}</p>
            <pre class="najm-code-block">${escapeHtml(file.code)}</pre>
          </article>
        `
      ).join('');
    }
  }

  private bindInputEvents() {
    // Title screen buttons
    this.root.querySelector('#btnStartMatch')?.addEventListener('click', () => {
      this.titleScreen.classList.add('hidden');
      this.hudLayer.classList.remove('hidden');
      this.callbacks.onStartMatch();
    });

    const openUnity = () => this.unityModal.classList.remove('hidden');
    this.root.querySelector('#btnOpenUnitySpec')?.addEventListener('click', openUnity);
    this.root.querySelector('#btnHudUnity')?.addEventListener('click', openUnity);
    this.root.querySelector('#btnPauseUnity')?.addEventListener('click', openUnity);
    this.root.querySelector('#btnCloseUnity')?.addEventListener('click', () => {
      this.unityModal.classList.add('hidden');
    });

    this.root.querySelectorAll('.najm-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.root.querySelectorAll('.najm-tab-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const tab = (btn as HTMLElement).dataset.tab === 'files' ? 'files' : 'spec';
        this.renderUnityTab(tab);
      });
    });

    // Pause / Resume / Restart
    this.root.querySelector('#btnPause')?.addEventListener('click', () => this.callbacks.onTogglePause());
    this.root.querySelector('#btnResume')?.addEventListener('click', () => this.callbacks.onTogglePause());
    this.root.querySelector('#btnRestart')?.addEventListener('click', () => {
      this.pauseModal.classList.add('hidden');
      this.callbacks.onStartMatch();
    });

    // Camera cycle
    let camIdx = 0;
    const camModes: BroadcastCameraMode[] = ['BROADCAST', 'TACTICAL_WIDE'];
    this.camBtnEl.addEventListener('click', () => {
      camIdx = (camIdx + 1) % camModes.length;
      const mode = camModes[camIdx];
      this.camBtnEl.textContent = mode === 'BROADCAST' ? 'CAM: TV' : 'CAM: WIDE';
      this.callbacks.onSetCameraMode(mode);
    });

    // Replay
    this.replayBtnEl.addEventListener('click', () => {
      if (this.replayBtnEl.dataset.active === '1') {
        this.callbacks.onStopReplay();
      } else {
        this.callbacks.onSetCameraMode('REPLAY');
      }
    });

    // Graphics preset cycle
    const presets: GraphicsPreset[] = ['LOW', 'MEDIUM', 'HIGH'];
    let presetIdx = 1;
    this.qualityBtnEl.addEventListener('click', () => {
      presetIdx = (presetIdx + 1) % presets.length;
      const preset = presets[presetIdx];
      this.qualityBtnEl.textContent = preset === 'MEDIUM' ? 'MED' : preset;
      this.callbacks.onSetPreset(preset);
    });

    // Audio mute
    this.audioBtnEl.addEventListener('click', () => {
      const muted = this.callbacks.onToggleMute();
      this.audioBtnEl.textContent = muted ? 'MUTED' : 'AUDIO';
    });

    // Settings drawer
    this.root.querySelector('#btnSettings')?.addEventListener('click', () => {
      this.settingsOpen = !this.settingsOpen;
      this.settingsPanel.classList.toggle('hidden', !this.settingsOpen);
    });

    this.root.querySelector('#rngCamHeight')?.addEventListener('input', (e) => {
      this.callbacks.onUpdateSettings({ cameraHeight: Number((e.target as HTMLInputElement).value) });
    });
    this.root.querySelector('#rngCamFov')?.addEventListener('input', (e) => {
      this.callbacks.onUpdateSettings({ cameraFov: Number((e.target as HTMLInputElement).value) });
    });
    this.root.querySelector('#rngJoySens')?.addEventListener('input', (e) => {
      this.sensitivity = Number((e.target as HTMLInputElement).value);
      this.callbacks.onUpdateSettings({ joystickSensitivity: this.sensitivity });
    });
    this.root.querySelector('#rngBtnScale')?.addEventListener('input', (e) => {
      this.buttonScale = Number((e.target as HTMLInputElement).value);
      this.actionPadEl.style.transform = `scale(${this.buttonScale})`;
      this.callbacks.onUpdateSettings({ buttonScale: this.buttonScale });
    });

    const setFormation = (f: FormationId) => this.callbacks.onUpdateSettings({ formation: f });
    this.root.querySelector('#btnForm433')?.addEventListener('click', () => setFormation('4-3-3'));
    this.root.querySelector('#btnForm442')?.addEventListener('click', () => setFormation('4-4-2'));

    // Tactical overlay visibility toggle
    this.root.querySelector('#chkTacticalOverlay')?.addEventListener('change', (e) => {
      const visible = (e.target as HTMLInputElement).checked;
      this.callbacks.onUpdateSettings({ showTacticalOverlay: visible });
      this.tacticalOverlayEl.classList.toggle('hidden', !visible);
    });

    // Team Color Picker -> updates .najm-team-pill CSS variables & 3D kits
    const clrHomeBg = this.root.querySelector('#clrHomeBg') as HTMLInputElement;
    const clrHomeFg = this.root.querySelector('#clrHomeFg') as HTMLInputElement;
    const clrAwayBg = this.root.querySelector('#clrAwayBg') as HTMLInputElement;
    const clrAwayFg = this.root.querySelector('#clrAwayFg') as HTMLInputElement;

    const applyTeamColors = (
      homeBg: string,
      homeFg: string,
      awayBg: string,
      awayFg: string
    ) => {
      this.overlayRootEl.style.setProperty('--home-pill-bg', homeBg);
      this.overlayRootEl.style.setProperty('--home-pill-fg', homeFg);
      this.overlayRootEl.style.setProperty('--away-pill-bg', awayBg);
      this.overlayRootEl.style.setProperty('--away-pill-fg', awayFg);

      clrHomeBg.value = homeBg;
      clrHomeFg.value = homeFg;
      clrAwayBg.value = awayBg;
      clrAwayFg.value = awayFg;

      this.callbacks.onSetTeamKitColor(0, homeBg);
      this.callbacks.onSetTeamKitColor(1, awayBg);
      this.callbacks.onUpdateSettings({
        homeKitColor: homeBg,
        homeTextColor: homeFg,
        awayKitColor: awayBg,
        awayTextColor: awayFg,
      });
    };

    clrHomeBg?.addEventListener('input', () =>
      applyTeamColors(clrHomeBg.value, clrHomeFg.value, clrAwayBg.value, clrAwayFg.value)
    );
    clrHomeFg?.addEventListener('input', () =>
      applyTeamColors(clrHomeBg.value, clrHomeFg.value, clrAwayBg.value, clrAwayFg.value)
    );
    clrAwayBg?.addEventListener('input', () =>
      applyTeamColors(clrHomeBg.value, clrHomeFg.value, clrAwayBg.value, clrAwayFg.value)
    );
    clrAwayFg?.addEventListener('input', () =>
      applyTeamColors(clrHomeBg.value, clrHomeFg.value, clrAwayBg.value, clrAwayFg.value)
    );

    const kitPresets: Record<string, [string, string, string, string]> = {
      derby: ['#0d7a5f', '#fef08a', '#c81e3a', '#f8fafc'],
      royal: ['#1d4ed8', '#fef08a', '#ea580c', '#ffffff'],
      night: ['#111827', '#34d399', '#7c3aed', '#f8fafc'],
    };
    this.root.querySelectorAll('.najm-preset-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = (btn as HTMLElement).dataset.preset ?? 'derby';
        const p = kitPresets[key];
        if (p) applyTeamColors(p[0], p[1], p[2], p[3]);
      });
    });

    // Simulated Power-Up Hold Duration Event for .najm-shot-meter CSS Keyframe animation
    const triggerSimulatedPowerHold = (durationMs = 750) => {
      if (this.simulatedShotTimer !== null) {
        window.clearTimeout(this.simulatedShotTimer);
      }
      this.simulatedShotActive = true;
      this.circleHeld = true;
      this.circleCharge = 0.12;
      this.shotChargeBarEl.style.setProperty('--shot-charge-duration', `${durationMs}ms`);
      // Restart CSS keyframe cleanly
      this.shotChargeBarEl.classList.remove('is-charging');
      void this.shotChargeBarEl.offsetWidth;
      this.shotChargeBarEl.classList.remove('hidden');
      this.shotChargeBarEl.classList.add('is-charging');

      this.overlayRootEl.dispatchEvent(
        new CustomEvent('najm:shot-power-hold', {
          bubbles: true,
          detail: { durationMs },
        })
      );

      this.simulatedShotTimer = window.setTimeout(() => {
        this.simulatedShotTimer = null;
        this.simulatedShotActive = false;
        this.circleHeld = false;
        this.circleCharge = 0.95;
        this.pendingCircleRelease = true;
      }, durationMs);
    };

    this.root.querySelector('#btnSimPowerShot')?.addEventListener('click', () => {
      triggerSimulatedPowerHold(780);
    });

    // GLB Realism Import / Export pipeline controls
    const inpPlayerGlb = this.root.querySelector('#inpPlayerGlb') as HTMLInputElement;
    const inpBallGlb = this.root.querySelector('#inpBallGlb') as HTMLInputElement;
    const glbStatus = this.root.querySelector('#glbPipelineStatus')!;

    this.root.querySelector('#btnImportPlayerGlb')?.addEventListener('click', () => inpPlayerGlb.click());
    this.root.querySelector('#btnImportBallGlb')?.addEventListener('click', () => inpBallGlb.click());

    inpPlayerGlb?.addEventListener('change', async () => {
      const file = inpPlayerGlb.files?.[0];
      if (!file) return;
      glbStatus.textContent = `Loading ${file.name}...`;
      try {
        const loadedName = await this.callbacks.onImportPlayerGlb(file);
        glbStatus.textContent = `Active Player GLB: ${loadedName}`;
      } catch (err) {
        glbStatus.textContent = `GLB Error: ${err instanceof Error ? err.message : 'Invalid file'}`;
      }
      inpPlayerGlb.value = '';
    });

    inpBallGlb?.addEventListener('change', async () => {
      const file = inpBallGlb.files?.[0];
      if (!file) return;
      glbStatus.textContent = `Loading ${file.name}...`;
      try {
        const loadedName = await this.callbacks.onImportBallGlb(file);
        glbStatus.textContent = `Active Ball GLB: ${loadedName}`;
      } catch (err) {
        glbStatus.textContent = `Ball GLB Error: ${err instanceof Error ? err.message : 'Invalid file'}`;
      }
      inpBallGlb.value = '';
    });

    this.root.querySelector('#btnExportPlayerGlb')?.addEventListener('click', async () => {
      glbStatus.textContent = 'Exporting athlete rig to .glb...';
      try {
        await this.callbacks.onExportPlayerGlb();
        glbStatus.textContent = 'Exported najm_footballer_rig.glb';
      } catch (err) {
        glbStatus.textContent = `Export failed: ${err instanceof Error ? err.message : 'Unknown error'}`;
      }
    });

    // Circular Analog Joystick (Multi-touch Pointer Events)
    const maxR = 48;
    const updateJoystick = (clientX: number, clientY: number) => {
      const rect = this.joyZoneEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      this.joyKnobEl.style.transform = `translate(${dx}px, ${dy}px)`;
      const rawMag = Math.min(1, dist / maxR);
      if (rawMag < 0.08) {
        this.joyX = 0;
        this.joyY = 0;
      } else {
        const scaled = Math.min(1, rawMag * this.sensitivity);
        const angle = Math.atan2(dy, dx);
        this.joyX = Math.cos(angle) * scaled;
        this.joyY = Math.sin(angle) * scaled;
      }
    };

    this.joyZoneEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.joyPointerId !== null) return;
      this.joyPointerId = e.pointerId;
      this.joyZoneEl.setPointerCapture(e.pointerId);
      updateJoystick(e.clientX, e.clientY);
    });
    this.joyZoneEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      updateJoystick(e.clientX, e.clientY);
    });
    const endJoy = (e: PointerEvent) => {
      if (e.pointerId !== this.joyPointerId) return;
      this.joyPointerId = null;
      this.joyX = 0;
      this.joyY = 0;
      this.joyKnobEl.style.transform = 'translate(0px, 0px)';
    };
    this.joyZoneEl.addEventListener('pointerup', endJoy);
    this.joyZoneEl.addEventListener('pointercancel', endJoy);

    // PlayStation-style Touch Action Buttons
    const bindHoldBtn = (
      selector: string,
      onDown: () => void,
      onUp?: () => void
    ) => {
      const el = this.root.querySelector(selector);
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.classList.add('pressed');
        onDown();
      });
      const release = () => {
        if (!el.classList.contains('pressed')) return;
        el.classList.remove('pressed');
        onUp?.();
      };
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('pointerleave', release);
    };

    bindHoldBtn('#btnCro', () => {
      this.pendingCross = true;
    });
    bindHoldBtn('#btnTri', () => {
      this.pendingTriangle = true;
    });
    bindHoldBtn('#btnSqu', () => {
      this.pendingSquare = true;
    });
    bindHoldBtn(
      '#btnCir',
      () => {
        this.circleHeld = true;
        this.circleCharge = 0.15;
      },
      () => {
        if (this.circleHeld) {
          this.circleHeld = false;
          this.pendingCircleRelease = true;
        }
      }
    );
    bindHoldBtn('#btnL1', () => {
      this.pendingSwitch = true;
    });
    bindHoldBtn(
      '#btnR1',
      () => {
        this.sprintHeld = true;
      },
      () => {
        this.sprintHeld = false;
      }
    );
    bindHoldBtn(
      '#btnL2',
      () => {
        this.jockeyHeld = true;
      },
      () => {
        this.jockeyHeld = false;
      }
    );

    // Desktop Keyboard Fallback + Title/Pause shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.heldKeys.add(e.code);

      if (e.code === 'Enter' && !this.titleScreen.classList.contains('hidden')) {
        this.titleScreen.classList.add('hidden');
        this.hudLayer.classList.remove('hidden');
        this.callbacks.onStartMatch();
        return;
      }
      if (e.code === 'Escape') {
        if (!this.unityModal.classList.contains('hidden')) {
          this.unityModal.classList.add('hidden');
        } else if (this.titleScreen.classList.contains('hidden')) {
          this.callbacks.onTogglePause();
        }
        return;
      }

      if (e.code === 'Space' || e.code === 'KeyK') this.pendingCross = true;
      if (e.code === 'KeyI') this.pendingTriangle = true;
      if (e.code === 'KeyJ') this.pendingSquare = true;
      if (e.code === 'KeyQ') this.pendingSwitch = true;
      if (e.code === 'KeyL') {
        this.circleHeld = true;
        this.circleCharge = 0.15;
      }
    });

    window.addEventListener('keyup', (e) => {
      this.heldKeys.delete(e.code);
      if (e.code === 'KeyL' && this.circleHeld) {
        this.circleHeld = false;
        this.pendingCircleRelease = true;
      }
    });

    window.addEventListener('blur', () => {
      this.heldKeys.clear();
      this.sprintHeld = false;
      this.jockeyHeld = false;
      this.circleHeld = false;
      this.joyPointerId = null;
      this.joyX = 0;
      this.joyY = 0;
      this.joyKnobEl.style.transform = 'translate(0px, 0px)';
    });
  }

  sampleInput(): TouchControlState {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    if (this.circleHeld) {
      this.circleCharge = Math.min(1, this.circleCharge + dt * 1.45);
    }

    let kx = 0;
    let ky = 0;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) kx -= 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) kx += 1;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) ky -= 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) ky += 1;
    if (kx !== 0 && ky !== 0) {
      const inv = 1 / Math.SQRT2;
      kx *= inv;
      ky *= inv;
    }

    const moveX = this.joyX !== 0 || this.joyY !== 0 ? this.joyX : kx;
    const moveY = this.joyX !== 0 || this.joyY !== 0 ? this.joyY : ky;

    const state: TouchControlState = {
      moveX,
      moveY,
      sprint: this.sprintHeld || this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight'),
      jockey: this.jockeyHeld || this.heldKeys.has('KeyC'),
      chargingShot: this.circleHeld,
      shotCharge: this.circleCharge,
      justPressedCross: this.pendingCross,
      justPressedTriangle: this.pendingTriangle,
      justPressedSquare: this.pendingSquare,
      justReleasedCircle: this.pendingCircleRelease,
      justPressedSwitch: this.pendingSwitch,
    };

    this.pendingCross = false;
    this.pendingTriangle = false;
    this.pendingSquare = false;
    this.pendingCircleRelease = false;
    this.pendingSwitch = false;
    if (!this.circleHeld) this.circleCharge = 0;

    return state;
  }

  updateHud(s: MatchHudSnapshot) {
    this.homeScoreEl.textContent = String(s.homeScore);
    this.awayScoreEl.textContent = String(s.awayScore);

    // Map 180s match clock to 90:00 football match display
    const displayTotalSec = Math.floor((s.clockSeconds / 180) * 90 * 60);
    const mins = Math.floor(displayTotalSec / 60);
    const secs = displayTotalSec % 60;
    this.clockEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    this.halfEl.textContent = s.half === 1 ? '1H' : '2H';

    this.playerTagEl.textContent = `#${s.activePlayerNumber} ${s.activePlayerName}`;
    this.staminaFillEl.style.width = `${Math.round(s.activeStamina * 100)}%`;

    this.offsideBadgeEl.classList.toggle('hidden', !s.offsideFlag);

    if (s.bannerText) {
      this.bannerEl.textContent = s.bannerText;
      this.bannerEl.classList.remove('hidden');
    } else {
      this.bannerEl.classList.add('hidden');
    }

    const showShotMeter = this.simulatedShotActive || (this.circleHeld && s.possessingTeam === 0);
    if (showShotMeter) {
      if (!this.shotChargeBarEl.classList.contains('is-charging')) {
        this.shotChargeBarEl.style.setProperty('--shot-charge-duration', '720ms');
        this.shotChargeBarEl.classList.remove('hidden');
        this.shotChargeBarEl.classList.add('is-charging');
      }
      this.shotPowerValueEl.textContent = `${Math.round(this.circleCharge * 100)}%`;
    } else {
      this.shotChargeBarEl.classList.remove('is-charging');
      this.shotChargeBarEl.classList.add('hidden');
      this.shotChargeFillEl.style.width = '0%';
      this.shotPowerValueEl.textContent = '0%';
    }

    this.updateTacticalOverlay(s.tactical);

    // Update Offense / Defense labels on PlayStation buttons when possession changes
    if (s.possessingTeam !== this.lastPossessingTeam) {
      this.lastPossessingTeam = s.possessingTeam;
      const offense = s.possessingTeam === 0;
      this.triSubEl.textContent = offense ? 'THROUGH' : 'GK RUSH';
      this.cirSubEl.textContent = offense ? 'SHOOT' : 'SLIDE';
      this.croSubEl.textContent = offense ? 'PASS' : 'PRESS';
      this.squSubEl.textContent = offense ? 'CROSS' : '2ND';
    }

    this.replayBtnEl.disabled = !s.replayAvailable && !s.isReplaying;
    this.replayBtnEl.dataset.active = s.isReplaying ? '1' : '0';
    this.replayBtnEl.textContent = s.isReplaying ? 'EXIT REPLAY' : 'REPLAY';

    const showModal = s.phase === 'PAUSED' || s.phase === 'FULL_TIME';
    this.pauseModal.classList.toggle('hidden', !showModal);
    if (showModal) {
      const titleEl = this.root.querySelector('#pauseModalTitle')!;
      const scoreEl = this.root.querySelector('#pauseModalScore')!;
      const resumeBtn = this.root.querySelector('#btnResume') as HTMLButtonElement;
      titleEl.textContent = s.phase === 'FULL_TIME' ? 'FULL TIME' : 'MATCH PAUSED';
      scoreEl.textContent = `${s.homeName} ${s.homeScore} — ${s.awayScore} ${s.awayName}`;
      resumeBtn.style.display = s.phase === 'FULL_TIME' ? 'none' : 'inline-flex';
    }
  }

  private updateTacticalOverlay(tac: TacticalOverlayData) {
    this.tacticalOverlayEl.classList.toggle('hidden', !tac.visible);
    if (!tac.visible) return;

    this.tacFormationEl.textContent = tac.activeFormation;
    const w = this.tacPitchEl.clientWidth || 212;
    const h = this.tacPitchEl.clientHeight || 110;

    this.tacBallEl.style.transform = `translate3d(${tac.ballXNorm * w}px, ${tac.ballZNorm * h}px, 0)`;

    for (let i = 0; i < tac.homePlayers.length; i++) {
      const hp = tac.homePlayers[i];
      const dot = this.homeDotEls[i];
      const vec = this.homeVectorEls[i];
      if (!dot || !vec) continue;

      const xPx = hp.xNorm * w;
      const yPx = hp.zNorm * h;
      dot.style.transform = `translate3d(${xPx}px, ${yPx}px, 0)`;
      dot.classList.toggle('is-active', hp.isActive);
      dot.classList.toggle('is-gk', hp.isGk);

      const speedMag = Math.hypot(hp.vxNorm, hp.vzNorm);
      if (speedMag > 0.08) {
        const lineLen = Math.min(26, speedMag * 22);
        const angleDeg = (Math.atan2(hp.vzNorm * h, hp.vxNorm * w) * 180) / Math.PI;
        vec.style.width = `${lineLen.toFixed(1)}px`;
        vec.style.opacity = hp.isActive ? '0.95' : '0.62';
        vec.style.transform = `translate3d(${xPx}px, ${yPx}px, 0) rotate(${angleDeg.toFixed(1)}deg)`;
      } else {
        vec.style.width = '0px';
        vec.style.opacity = '0';
        vec.style.transform = `translate3d(${xPx}px, ${yPx}px, 0) rotate(0deg)`;
      }
    }

    for (let i = 0; i < tac.awayPlayers.length; i++) {
      const ap = tac.awayPlayers[i];
      const dot = this.awayDotEls[i];
      if (!dot) continue;
      dot.style.transform = `translate3d(${ap.xNorm * w}px, ${ap.zNorm * h}px, 0)`;
      dot.classList.toggle('is-gk', ap.isGk);
    }
  }
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}
