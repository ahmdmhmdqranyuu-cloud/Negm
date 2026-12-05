# NAJM ALMALAEB (نجم الملاعب) — Unity 6 Phase 1 Technical Specification & Build Guide

## 1. Verified Development Environment Capabilities

Audited directly inside the active container (`Linux localhost 4.19.0-gvisor x86_64`):
- **Available Tools**: Node.js `v22.23.5`, npm `10.9.9`, TypeScript `7.0.2`, Vite `8.3.0`, Three.js `0.186.0`, XR Blocks `0.25.0`.
- **Unavailable in Container**: Unity Editor (`unity` / `unity-hub`), .NET / Mono C# compiler (`dotnet` / `mono`), Android SDK / NDK / JDK / Gradle (`gradle`, `adb`, `javac`).
- **Verification Status**:
  - The interactive **WebGL / Three.js Broadcast Football Prototype** (`src/`) compiles with `tsc --noEmit` and builds with `vite build` in this environment.
  - The **Unity 6 C# source files** (`unity/NajmAlmalaeb/Assets/_Project/...`) are authored against Unity 6 (`6000.0 LTS`) APIs and **have NOT been compiled by Unity or Roslyn/dotnet in this container**. Compilation, scene serialization, prefab wiring, and Android APK generation require opening the project in Unity 6 Editor.

---

## 2. Unity 6 Project Architecture

Modular assembly separation (`Assembly Definition` / `.asmdef`) enforces strict compile boundaries so gameplay never depends directly on transport/SDK code:

- `Najm.Core` (`GameCore`): Service registry, game state machine, match configuration, graphics quality preset controller (`LOW`, `MEDIUM`, `HIGH` URP Asset switching).
- `Najm.Gameplay` (`Gameplay`): Transport-agnostic `IMatchAuthority`, `IMatchTransport`, `IPlayerInputSource`, `MatchManager`, `BallController`, `PlayerController`, `PlayerAI`, `TeamAI`, `GoalkeeperAI`, `FormationSystem`, `BroadcastCameraController`, `CircularAnalogStick`, `PlayStationActionPad`, `PlayerAnimatorDriver`, `StadiumAudioManager`, `MatchHUDController`.
- `Najm.Career` (`Career`): Offline-first `CareerManager`, `TransferManager`, `TournamentManager`, `SaveSystem` (atomic JSON + SHA-256 checksum + optional cloud conflict resolver), `PlayerCustomizationData`.
- `Najm.Networking` (`Networking`): `OnlineManager`, `MatchmakingManager`, `NetworkMatchManager`, `NetworkInputCommand` implementing `IMatchTransport` / `IMatchAuthority` via Unity Gaming Services + Netcode for GameObjects.
- `Najm.Tests` (`Tests/EditMode`): Automated EditMode tests for match rules, offside/goal detection, and input command validation.

---

## 3. Required Package List & Unity 6 Compatibility

Target Editor: **Unity 6 (6000.0 LTS)** with **Android Build Support (SDK, NDK, OpenJDK)**.
See `Packages/manifest.reference.json` for exact package IDs. Note: verify exact minor/patch resolution in Unity 6 Package Manager (`Window > Package Manager`) upon first Editor launch, as `com.unity.services.multiplayer` unifies Sessions/Lobby/Relay/Matchmaker workflows in Unity 6:
- `com.unity.render-pipelines.universal` (URP for Mobile — Low/Medium/High pipeline assets)
- `com.unity.inputsystem` (Multi-touch EnhancedTouch + Gamepad fallback)
- `com.unity.netcode.gameobjects` + `com.unity.transport` (Authoritative state sync & client input RPCs)
- `com.unity.services.authentication`, `com.unity.services.multiplayer`, `com.unity.services.lobby`, `com.unity.services.matchmaker`, `com.unity.services.relay`
- `com.unity.ugui` + `com.unity.textmeshpro`
- `com.unity.test-framework`

---

## 4. Multiplayer Architecture (Day-One Authority Separation)

```
+---------------------------+        Input Commands Only        +-----------------------------------+
|  Client Phone (11v11 UI)  |  ==============================>  |  Authoritative Match Simulation   |
|  - CircularAnalogStick    |   (Tick, MoveX, MoveY, Buttons)   |  - Offline: LocalMatchAuthority   |
|  - PlayStationActionPad   |                                   |  - Ranked: Dedicated Server (NGO) |
|  - Client Interpolation   |  <==============================  |  - Casual: Relay Host + Validator |
+---------------------------+    Authoritative State Snapshot   +-----------------------------------+
```

- **Never trust a client phone for ranked match results.**
- **Casual / Private Room**: Unity Lobby + Relay (`UTP` over Relay) with match completion proof reported only in casual unranked mode.
- **Competitive Ranked 1v1**: Unity Matchmaker + Dedicated Linux Server build running `Najm.Gameplay` in headless `-batchmode -nographics` mode via `NetworkMatchManager`. Server validates cooldowns, stamina, ball possession, goals, fouls, and timer, then submits signed match results from server backend to ranking storage.

---

## 5. Scene Hierarchy (`Assets/_Project/Scenes/`)

1. `00_Bootstrap.unity`
   - `AppRoot` (`GameBootstrap`, `ServiceLocator`, `GraphicsQualityPresetManager`, `AudioListener`)
   - `NetworkRoot` (`NetworkManager`, `UnityTransport`, `OnlineManager`, `MatchmakingManager`)
2. `01_MainMenu_Career.unity`
   - `MenuCamera`, `StudioShowcaseRig`, `UICanvas` (`MainMenuView`, `CareerHubView`, `OnlineLobbyView`, `SettingsView`)
3. `02_MatchStadium.unity`
   - `Lighting` (`DirectionalLight` Key, `ReflectionProbe`, URP Volume)
   - `BroadcastCameraRig` (`Camera`, `BroadcastCameraController`, `ReplayBufferRecorder`)
   - `StadiumEnvironment` (`PitchMesh`, `PitchMarkings`, `Goal_Home`, `Goal_Away`, `Floodlights`, `CrowdInstancer`)
   - `MatchSimulation` (`MatchManager`, `LocalOrNetworkAuthority`, `FormationSystem`, `TeamAI_Home`, `TeamAI_Away`, `MatchBall`)
   - `TeamsRoot` (`HomeTeam_11` [10 Outfield + 1 GK], `AwayTeam_11` [10 Outfield + 1 GK])
   - `TouchControlsCanvas` (`CircularAnalogStick` [Left], `PlayStationActionPad` [Right: Triangle/Circle/Cross/Square + L1/R1/L2], `MatchHUDController`)

---

## 6. Missing Assets & External Dependencies (Required Before Phase 7)

No external assets are falsely claimed as present. Before entering Phase 7, integrate properly licensed assets into `Assets/_Project/Art/` and `Assets/_Project/Audio/`:
1. **3D Humanoid Footballer Rig (`FBX`/`GLB`)**: Unity Humanoid avatar with LOD0/LOD1/LOD2, separable jersey/shorts/boots/skin/hair materials, and texture slots for kit numbers.
2. **Animation Clips (`FBX`)**: Idle, Walk, Jog, Sprint, Dribble, Short Pass, Through Pass, Cross, Shot Windup/Strike, Standing Tackle, Slide Tackle, Header Jump, GK Ready/Dive Left/Dive Right/Catch, Celebration.
3. **3D Stadium Modular Pack (`FBX`/`URP`)**: Stands, roof truss, floodlight towers, corner flags, advertising boards, goalposts & shader-animated net.
4. **Audio Clips (`WAV`/`OGG`)**: Referee whistle pack, ball kick/post/net impacts, looping crowd ambience, goal roar, optional Arabic/English commentary stems.

---

## 7. Exact Steps Required to Build the First Android APK

1. **Install Unity 6**: Install **Unity 6000.0 LTS** via Unity Hub with the **Android Build Support** module (Android SDK, NDK, OpenJDK).
2. **Create / Open Project**: Create a new **Universal 3D (URP)** project named `NajmAlmalaeb` in Unity 6, then copy `Assets/_Project/` from `/unity/NajmAlmalaeb/Assets/_Project/` into the Unity project's `Assets/` folder.
3. **Install Packages**: Open `Window > Package Manager` and install the packages listed in `Packages/manifest.reference.json` (`Input System`, `Netcode for GameObjects`, `Multiplayer Services`, `URP`, `Test Framework`).
4. **Configure Input & Graphics**:
   - `Edit > Project Settings > Player > Other Settings > Active Input Handling`: set to **Input System Package (New)**.
   - Create three URP Assets (`URP_Low`, `URP_Medium`, `URP_High`) under `Assets/_Project/Settings/URP/` and assign them to `QualitySettings` and `GraphicsQualityPresetManager`.
5. **Create Scenes & Build Settings**: Create `00_Bootstrap`, `01_MainMenu_Career`, and `02_MatchStadium` matching Section 5, and add them to `File > Build Profiles > Android > Scene List`.
6. **Android Player Settings**:
   - `Platform`: Switch to **Android**.
   - `Package Name`: `com.najmalmalaeb.football`
   - `Minimum API Level`: Android 10 (API 29); `Target API Level`: Automatic (highest installed, API 34+).
   - `Scripting Backend`: **IL2CPP**, `Target Architectures`: **ARM64** (required for Google Play & optimal performance).
   - `Graphics APIs`: **Vulkan** (primary) + **OpenGLES3** (fallback).
7. **Run EditMode Tests**: Open `Window > General > Test Runner > EditMode` and run `Najm.Tests` to validate match rules and input bounds.
8. **Build APK**: Click `File > Build Profiles > Build` (with `Development Build` enabled for Phase 1 profiling), select output `NajmAlmalaeb_Phase1.apk`, and deploy via `adb install -r NajmAlmalaeb_Phase1.apk`.
