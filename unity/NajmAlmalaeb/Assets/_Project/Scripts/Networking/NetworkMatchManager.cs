using System;
using Unity.Netcode;
using UnityEngine;
using NajmAlmalaeb.Gameplay;
using NajmAlmalaeb.Gameplay.MatchManager;

namespace NajmAlmalaeb.Networking
{
    public enum OnlineSessionTier
    {
        CasualRelay,
        RankedDedicatedServer
    }

    /// <summary>
    /// Server-authoritative Netcode bridge. Clients submit PlayerInputCommand via ServerRpc;
    /// server validates inputs, steps MatchManager, and broadcasts authoritative MatchSnapshot state.
    /// Ranked results are never accepted from client devices.
    /// </summary>
    public sealed class NetworkMatchManager : NetworkBehaviour, IMatchTransport
    {
        [SerializeField] private MatchManager matchManager;
        [SerializeField] private OnlineSessionTier sessionTier = OnlineSessionTier.RankedDedicatedServer;

        private readonly NetworkVariable<uint> _serverTick = new(0, NetworkVariableReadPermission.Everyone, NetworkVariableWritePermission.Server);
        private readonly NetworkVariable<byte> _homeScore = new(0, NetworkVariableReadPermission.Everyone, NetworkVariableWritePermission.Server);
        private readonly NetworkVariable<byte> _awayScore = new(0, NetworkVariableReadPermission.Everyone, NetworkVariableWritePermission.Server);
        private readonly NetworkVariable<Vector3> _ballPosition = new(Vector3.zero, NetworkVariableReadPermission.Everyone, NetworkVariableWritePermission.Server);
        private readonly NetworkVariable<Vector3> _ballVelocity = new(Vector3.zero, NetworkVariableReadPermission.Everyone, NetworkVariableWritePermission.Server);

        public bool IsConnected => NetworkManager.Singleton != null && NetworkManager.Singleton.IsConnectedClient;
        public int RoundTripPingMs { get; private set; }
        public OnlineSessionTier SessionTier => sessionTier;

        public event Action<MatchSnapshot> OnSnapshotReceived;

        public override void OnNetworkSpawn()
        {
            if (matchManager != null)
            {
                matchManager.InitializeAuthority(IsServer);
            }
        }

        public void SendInputCommand(PlayerInputCommand command)
        {
            if (!IsSpawned) return;
            command.ClampAndSanitize();
            SubmitInputServerRpc(
                command.Tick,
                command.TeamIndex,
                command.MoveAxis,
                (ushort)command.HeldButtons,
                (ushort)command.PressedThisTick,
                command.HoldChargeSeconds
            );
        }

        [ServerRpc(RequireOwnership = false)]
        private void SubmitInputServerRpc(
            uint tick,
            byte teamIndex,
            Vector2 moveAxis,
            ushort heldButtons,
            ushort pressedButtons,
            float holdCharge,
            ServerRpcParams rpcParams = default)
        {
            // Server-side input validation & team ownership check
            byte expectedTeam = rpcParams.Receive.SenderClientId == NetworkManager.ServerClientId ? (byte)0 : (byte)1;
            if (sessionTier == OnlineSessionTier.RankedDedicatedServer)
            {
                expectedTeam = (byte)(rpcParams.Receive.SenderClientId % 2);
            }

            if (teamIndex != expectedTeam) return;

            var validated = new PlayerInputCommand
            {
                Tick = tick,
                TeamIndex = expectedTeam,
                MoveAxis = moveAxis,
                HeldButtons = (MatchActionButtons)heldButtons,
                PressedThisTick = (MatchActionButtons)pressedButtons,
                HoldChargeSeconds = holdCharge
            };
            validated.ClampAndSanitize();
            matchManager?.SubmitPlayerInput(validated);
        }

        private void FixedUpdate()
        {
            if (!IsSpawned) return;

            if (IsServer && matchManager != null)
            {
                matchManager.StepSimulation(Time.fixedDeltaTime);
                MatchSnapshot snap = matchManager.CaptureSnapshot();
                _serverTick.Value = snap.Tick;
                _homeScore.Value = snap.HomeScore;
                _awayScore.Value = snap.AwayScore;
                _ballPosition.Value = snap.BallPosition;
                _ballVelocity.Value = snap.BallVelocity;
            }
            else if (IsClient)
            {
                OnSnapshotReceived?.Invoke(new MatchSnapshot
                {
                    Tick = _serverTick.Value,
                    HomeScore = _homeScore.Value,
                    AwayScore = _awayScore.Value,
                    BallPosition = _ballPosition.Value,
                    BallVelocity = _ballVelocity.Value
                });
            }
        }

        public void RequestReconnect()
        {
            Debug.Log("[Najm.Networking] Reconnection flow triggered via Unity Multiplayer Sessions.");
        }
    }
}
