using System;
using UnityEngine;

namespace NajmAlmalaeb.Gameplay
{
    [Flags]
    public enum MatchActionButtons : ushort
    {
        None = 0,
        CrossPassOrPress = 1 << 0,      // PlayStation Cross (X)
        CircleShootOrTackle = 1 << 1,   // PlayStation Circle (O)
        TriangleThroughOrGkRush = 1 << 2, // PlayStation Triangle
        SquareLobOrTeamPress = 1 << 3,  // PlayStation Square
        L1SwitchPlayer = 1 << 4,
        R1Sprint = 1 << 5,
        L2Jockey = 1 << 6
    }

    [Serializable]
    public struct PlayerInputCommand
    {
        public uint Tick;
        public byte TeamIndex; // 0 = Home, 1 = Away
        public Vector2 MoveAxis; // Clamped unit circle [-1..1]
        public MatchActionButtons HeldButtons;
        public MatchActionButtons PressedThisTick;
        public MatchActionButtons ReleasedThisTick;
        public float HoldChargeSeconds;

        public void ClampAndSanitize()
        {
            if (MoveAxis.sqrMagnitude > 1f)
            {
                MoveAxis.Normalize();
            }
            HoldChargeSeconds = Mathf.Clamp(HoldChargeSeconds, 0f, 1.5f);
        }
    }

    public interface IPlayerInputSource
    {
        PlayerInputCommand SampleCommand(uint tick, byte teamIndex);
    }

    public interface IMatchAuthority
    {
        bool IsServerAuthoritative { get; }
        void SubmitPlayerInput(PlayerInputCommand command);
        void StepSimulation(float fixedDeltaTime);
        MatchSnapshot CaptureSnapshot();
    }

    public interface IMatchTransport
    {
        bool IsConnected { get; }
        int RoundTripPingMs { get; }
        event Action<MatchSnapshot> OnSnapshotReceived;
        void SendInputCommand(PlayerInputCommand command);
        void RequestReconnect();
    }

    [Serializable]
    public struct MatchSnapshot
    {
        public uint Tick;
        public float MatchClockSeconds;
        public byte HomeScore;
        public byte AwayScore;
        public byte MatchPhase; // 0=PreKickoff, 1=Live, 2=Goal, 3=SetPiece, 4=FullTime
        public Vector3 BallPosition;
        public Vector3 BallVelocity;
        public int ActiveHomePlayerIndex;
        public int ActiveAwayPlayerIndex;
    }
}
