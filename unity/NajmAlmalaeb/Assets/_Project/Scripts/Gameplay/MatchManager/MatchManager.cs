using System;
using UnityEngine;
using NajmAlmalaeb.Gameplay.FootballPhysics;

namespace NajmAlmalaeb.Gameplay.MatchManager
{
    public enum MatchPhase : byte
    {
        PreKickoff = 0,
        Live = 1,
        GoalCelebration = 2,
        SetPiece = 3,
        FullTime = 4
    }

    public sealed class MatchManager : MonoBehaviour, IMatchAuthority
    {
        [Header("Dependencies")]
        [SerializeField] private BallController ball;
        [SerializeField] private float matchDurationSeconds = 180f;

        public bool IsServerAuthoritative { get; private set; } = true;
        public uint CurrentTick { get; private set; }
        public float MatchClockSeconds { get; private set; }
        public byte HomeScore { get; private set; }
        public byte AwayScore { get; private set; }
        public MatchPhase Phase { get; private set; } = MatchPhase.PreKickoff;
        public int ActiveHomePlayerIndex { get; private set; } = 9;
        public int ActiveAwayPlayerIndex { get; private set; } = 9;

        private PlayerInputCommand _latestHomeCommand;
        private PlayerInputCommand _latestAwayCommand;

        public event Action<byte, byte> OnScoreChanged;
        public event Action<MatchPhase> OnPhaseChanged;

        public void InitializeAuthority(bool isServerAuthoritative)
        {
            IsServerAuthoritative = isServerAuthoritative;
            if (ball != null)
            {
                ball.OnGoalScored += HandleGoalScored;
                ball.OnOutOfBounds += HandleOutOfBounds;
            }
        }

        public void StartKickoff()
        {
            MatchClockSeconds = 0f;
            HomeScore = 0;
            AwayScore = 0;
            if (ball != null) ball.ResetToSpot(new Vector3(0f, 0.11f, 0f));
            SetPhase(MatchPhase.Live);
        }

        public void SubmitPlayerInput(PlayerInputCommand command)
        {
            command.ClampAndSanitize();
            if (command.TeamIndex == 0) _latestHomeCommand = command;
            else _latestAwayCommand = command;
        }

        public void StepSimulation(float fixedDeltaTime)
        {
            if (!IsServerAuthoritative || Phase != MatchPhase.Live) return;

            CurrentTick++;
            MatchClockSeconds += fixedDeltaTime;

            if (ball != null)
            {
                ball.StepPhysics(fixedDeltaTime);
            }

            if (MatchClockSeconds >= matchDurationSeconds)
            {
                SetPhase(MatchPhase.FullTime);
            }
        }

        public MatchSnapshot CaptureSnapshot()
        {
            return new MatchSnapshot
            {
                Tick = CurrentTick,
                MatchClockSeconds = MatchClockSeconds,
                HomeScore = HomeScore,
                AwayScore = AwayScore,
                MatchPhase = (byte)Phase,
                BallPosition = ball != null ? ball.transform.position : Vector3.zero,
                BallVelocity = ball != null ? ball.Velocity : Vector3.zero,
                ActiveHomePlayerIndex = ActiveHomePlayerIndex,
                ActiveAwayPlayerIndex = ActiveAwayPlayerIndex
            };
        }

        private void HandleGoalScored(int scoringTeamIndex)
        {
            if (Phase != MatchPhase.Live) return;
            if (scoringTeamIndex == 0) HomeScore++;
            else AwayScore++;

            OnScoreChanged?.Invoke(HomeScore, AwayScore);
            SetPhase(MatchPhase.GoalCelebration);
        }

        private void HandleOutOfBounds(Vector3 exitPos, int lastTouchTeamIndex)
        {
            if (Phase != MatchPhase.Live || ball == null) return;
            // Clamp restart spot inside touchlines (Phase 1 baseline: throw-in / corner / goal kick spot)
            Vector3 restartSpot = new(
                Mathf.Clamp(exitPos.x, -51f, 51f),
                0.11f,
                Mathf.Clamp(exitPos.z, -33f, 33f)
            );
            ball.ResetToSpot(restartSpot);
        }

        private void SetPhase(MatchPhase next)
        {
            Phase = next;
            OnPhaseChanged?.Invoke(Phase);
        }

        private void OnDestroy()
        {
            if (ball != null)
            {
                ball.OnGoalScored -= HandleGoalScored;
                ball.OnOutOfBounds -= HandleOutOfBounds;
            }
        }
    }
}
