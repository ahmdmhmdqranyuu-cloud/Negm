export interface SpecSection {
  id: string;
  title: string;
  badge: string;
  body: string;
}

export interface UnityFilePreview {
  path: string;
  module: string;
  summary: string;
  code: string;
}

export const UNITY_PHASE1_SECTIONS: SpecSection[] = [
  {
    id: 'env',
    title: '1. Verified Environment Capabilities',
    badge: 'AUDITED',
    body: `Container OS: Linux x86_64 (4.19.0-gvisor)
Available Runtimes: Node.js v22.23.5, npm 10.9.9, TypeScript 7.0.2, Vite 8.3.0, Three.js 0.186.0, XR Blocks 0.25.0.
Unavailable in Container: Unity Editor, Unity Hub, .NET/Mono C# Compiler (dotnet/mono), Android SDK/NDK, Gradle, ADB, JDK (javac).

Honest Compliance Guarantee:
• Unity 6 C# source files under /unity/NajmAlmalaeb/ are authored to Unity 6 (6000.0 LTS) API standards and HAVE NOT been compiled by Unity or Roslyn in this container.
• This live web viewport runs a genuine 3D WebGL/Three.js Broadcast Prototype (11v11 gameplay, broadcast camera, circular analog stick, PlayStation geometric buttons) to validate match feel and camera framing before Unity Editor import.`,
  },
  {
    id: 'arch',
    title: '2. Unity 6 Project Architecture & Modules',
    badge: 'MODULAR ASMDEF',
    body: `Assembly Definitions (.asmdef) isolate gameplay from online transport:
• Najm.Core (GameCore): ServiceLocator, GameBootstrap, GraphicsQualityPresetManager (LOW/MEDIUM/HIGH URP assets).
• Najm.Gameplay (Gameplay): Transport-agnostic interfaces (IMatchAuthority, IMatchTransport, IPlayerInputSource), MatchManager, BallController, FootballPlayerAgent, TeamAICoordinator, FormationPresets, BroadcastCameraController, CircularAnalogStick, PlayStationActionPad.
• Najm.Networking (Networking): OnlineManager (UGS Auth/Sessions), NetworkMatchManager (NGO Server-Authoritative Bridge).
• Najm.Career (Career): Offline-first CareerSaveSystem, PlayerCustomizationData, cloud conflict resolver.
• Najm.Tests (Tests/EditMode): Automated NUnit tests for input clamping and 11v11 pitch formation bounds.`,
  },
  {
    id: 'packages',
    title: '3. Required Unity 6 Package Stack',
    badge: 'UNITY 6000.0 LTS',
    body: `Reference manifest: /unity/NajmAlmalaeb/Packages/manifest.reference.json
• com.unity.render-pipelines.universal (URP Mobile: Low / Medium / High presets)
• com.unity.inputsystem (Multi-touch EnhancedTouch + Gamepad)
• com.unity.netcode.gameobjects + com.unity.transport (Authoritative RPC & snapshot sync)
• com.unity.services.authentication + com.unity.services.multiplayer + relay + lobby + matchmaker
• com.unity.ugui + com.unity.textmeshpro
• com.unity.test-framework

Note: Verify exact patch versions in Unity 6 Package Manager on first Editor launch.`,
  },
  {
    id: 'multiplayer',
    title: '4. Multiplayer Authority Architecture',
    badge: 'DAY-ONE SERVER AUTH',
    body: `Client Phone (11v11 UI)  ──[Input Commands Only: Tick, MoveAxis, Buttons]──>  MatchAuthority
Client Interpolation     <──[Authoritative Snapshot: Ball, Score, Clock]──     (Offline / Relay / Dedicated Server)

• Casual / Private Rooms: Unity Lobby + Relay (UTP).
• Competitive Ranked 1v1: Unity Matchmaker + Dedicated Linux Headless Server (-batchmode -nographics).
• Anti-Cheat Rule: Client devices NEVER submit trusted match scores, goals, or timers for ranked matches.`,
  },
  {
    id: 'hierarchy',
    title: '5. Scene Hierarchy & Missing Assets',
    badge: '3 SCENES',
    body: `Scenes:
1) 00_Bootstrap.unity: AppRoot (ServiceLocator, GraphicsQualityPresetManager) + NetworkRoot (NetworkManager, OnlineManager)
2) 01_MainMenu_Career.unity: MenuCamera + UICanvas (MainMenu, CareerHub, OnlineLobby, Settings)
3) 02_MatchStadium.unity: Lighting + BroadcastCameraRig + StadiumEnvironment + MatchSimulation + TeamsRoot (22 players) + TouchControlsCanvas

Missing Assets & GLB Pipeline Integration:
• Licensed Humanoid Footballer FBX/GLB rig (LOD0/1/2) — supported via GlbPlayerAssetLoader.cs (glTFast / Addressables) in Unity 6 and runtime GLTFLoader/GLTFExporter in the WebGL prototype
• Football animation clips (Run, Dribble, Pass, Shoot, Tackle, GK Dive)
• Modular 3D Stadium pack + Crowd + Audio stems (Whistle, Kicks, Crowd, Commentary)`,
  },
  {
    id: 'apk',
    title: '6. Exact Steps to Build the First Android APK',
    badge: 'ANDROID ARM64',
    body: `1. Install Unity 6 (6000.0 LTS) with Android Build Support (SDK, NDK, OpenJDK).
2. Create a Universal 3D (URP) project and copy /unity/NajmAlmalaeb/Assets/_Project/ into Assets/.
3. Install packages from Packages/manifest.reference.json via Package Manager.
4. Set Active Input Handling = Input System Package (New) and create URP_Low / URP_Medium / URP_High assets.
5. Add 00_Bootstrap, 01_MainMenu_Career, 02_MatchStadium to Android Build Profile.
6. Player Settings: Package Name com.najmalmalaeb.football, Min API 29, IL2CPP, ARM64, Vulkan + OpenGLES3.
7. Run EditMode tests in Test Runner -> Build APK -> adb install -r NajmAlmalaeb_Phase1.apk.`,
  },
];

export const UNITY_FILE_PREVIEWS: UnityFilePreview[] = [
  {
    path: 'Assets/_Project/Scripts/Gameplay/Interfaces/MatchInterfaces.cs',
    module: 'Najm.Gameplay',
    summary: 'Transport-agnostic authority, input command sanitization, and match snapshot contract.',
    code: `public enum MatchActionButtons : ushort {
    None = 0, CrossPassOrPress = 1 << 0, CircleShootOrTackle = 1 << 1,
    TriangleThroughOrGkRush = 1 << 2, SquareLobOrTeamPress = 1 << 3,
    L1SwitchPlayer = 1 << 4, R1Sprint = 1 << 5, L2Jockey = 1 << 6
}

public interface IMatchAuthority {
    bool IsServerAuthoritative { get; }
    void SubmitPlayerInput(PlayerInputCommand command);
    void StepSimulation(float fixedDeltaTime);
    MatchSnapshot CaptureSnapshot();
}`,
  },
  {
    path: 'Assets/_Project/Scripts/Gameplay/TouchControls/TouchControls.cs',
    module: 'Najm.Gameplay',
    summary: '360-degree CircularAnalogStick + PlayStationActionPad (Triangle/Circle/Cross/Square + L1/R1/L2).',
    code: `public sealed class CircularAnalogStick : MonoBehaviour, IPointerDownHandler, IDragHandler, IPointerUpHandler {
    public Vector2 Axis { get; private set; }
    // Multi-touch pointerId locked 360-degree radial analog vector (Zero D-pad / arrows).
}

public sealed class PlayStationActionPad : MonoBehaviour, IPlayerInputSource {
    public PlayerInputCommand SampleCommand(uint tick, byte teamIndex) { ... }
}`,
  },
  {
    path: 'Assets/_Project/Scripts/Gameplay/CameraSystem/BroadcastCameraController.cs',
    module: 'Najm.Gameplay',
    summary: 'TV broadcast framing with exponential damping, height/zoom, and goal celebration camera.',
    code: `Vector3 desiredFocus = new Vector3(
    Mathf.Clamp(ballTransform.position.x * 0.92f, -pitchHalfLength * 0.88f, pitchHalfLength * 0.88f),
    0f,
    Mathf.Clamp(ballTransform.position.z * 0.65f, -pitchHalfWidth * 0.65f, pitchHalfWidth * 0.65f)
);
_smoothedFocus = Vector3.Lerp(_smoothedFocus, desiredFocus, 1f - Mathf.Exp(-panFollowSmoothness * dt));`,
  },
  {
    path: 'Assets/_Project/Scripts/Networking/NetworkMatchManager.cs',
    module: 'Najm.Networking',
    summary: 'Netcode for GameObjects server-authoritative ServerRpc input validation & snapshot sync.',
    code: `[ServerRpc(RequireOwnership = false)]
private void SubmitInputServerRpc(uint tick, byte teamIndex, Vector2 moveAxis, ...) {
    byte expectedTeam = (byte)(rpcParams.Receive.SenderClientId % 2);
    if (teamIndex != expectedTeam) return;
    validated.ClampAndSanitize();
    matchManager?.SubmitPlayerInput(validated);
}`,
  },
  {
    path: 'Assets/_Project/Scripts/Career/CareerSaveSystem.cs',
    module: 'Najm.Career',
    summary: 'Offline-first atomic JSON save & cloud conflict resolver.',
    code: `public static CareerSavePayload ResolveCloudConflict(CareerSavePayload local, CareerSavePayload cloud) {
    if (cloud.currentMatchday > local.currentMatchday) return cloud;
    if (local.currentMatchday > cloud.currentMatchday) return local;
    return cloud.lastModifiedUtcTicks > local.lastModifiedUtcTicks ? cloud : local;
}`,
  },
  {
    path: 'Assets/_Project/Scripts/Gameplay/AnimationSystem/GlbPlayerAssetLoader.cs',
    module: 'Najm.Gameplay',
    summary: 'Unity 6 GLB/GLTF player & ball model loader contract with MaterialPropertyBlock kit tinting.',
    code: `public void ApplyTeamKitColor(Renderer[] renderers, Color primaryKitColor) {
    var mpb = new MaterialPropertyBlock();
    foreach (Renderer r in renderers) {
        if (r.name.Contains("Jersey", StringComparison.OrdinalIgnoreCase) ||
            r.name.Contains("Kit", StringComparison.OrdinalIgnoreCase)) {
            r.GetPropertyBlock(mpb);
            mpb.SetColor(KitPrimaryColorId, primaryKitColor);
            r.SetPropertyBlock(mpb);
        }
    }
}`,
  },
];
