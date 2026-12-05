using System;
using UnityEngine;

namespace NajmAlmalaeb.Gameplay.FootballPhysics
{
    [RequireComponent(typeof(Rigidbody), typeof(SphereCollider))]
    public sealed class BallController : MonoBehaviour
    {
        [Header("Pitch Bounds (Meters)")]
        [SerializeField] private float halfLength = 52f;
        [SerializeField] private float halfWidth = 34f;
        [SerializeField] private float goalHalfWidth = 3.66f;
        [SerializeField] private float goalHeight = 2.44f;

        [Header("Aerodynamics & Surface")]
        [SerializeField] private float grassDrag = 1.15f;
        [SerializeField] private float airDrag = 0.22f;
        [SerializeField] private float bounceRestitution = 0.62f;
        [SerializeField] private float magnusFactor = 0.085f;

        public Vector3 Velocity { get; private set; }
        public Vector3 AngularSpin { get; private set; }
        public int LastTouchTeamIndex { get; private set; } = -1;
        public int LastTouchPlayerId { get; private set; } = -1;

        public event Action<int> OnGoalScored; // 0 = Home scored (at +X), 1 = Away scored (at -X)
        public event Action<Vector3, int> OnOutOfBounds;

        private Rigidbody _rb;

        private void Awake()
        {
            _rb = GetComponent<Rigidbody>();
            _rb.isKinematic = true; // Driven deterministically by MatchAuthority fixed step
        }

        public void ResetToSpot(Vector3 position)
        {
            transform.position = position;
            Velocity = Vector3.zero;
            AngularSpin = Vector3.zero;
        }

        public void ApplyKick(Vector3 impulseVelocity, Vector3 spin, int teamIndex, int playerId)
        {
            Velocity = impulseVelocity;
            AngularSpin = spin;
            LastTouchTeamIndex = teamIndex;
            LastTouchPlayerId = playerId;
        }

        public void StepPhysics(float dt)
        {
            Vector3 pos = transform.position;
            bool airborne = pos.y > 0.115f;

            if (airborne)
            {
                Velocity += Physics.gravity * dt;
                Vector3 magnus = Vector3.Cross(AngularSpin, Velocity) * magnusFactor;
                Velocity += magnus * dt;
                Velocity *= Mathf.Max(0f, 1f - airDrag * dt);
            }
            else
            {
                Velocity *= Mathf.Max(0f, 1f - grassDrag * dt);
            }

            pos += Velocity * dt;

            // Ground bounce
            const float ballRadius = 0.11f;
            if (pos.y < ballRadius)
            {
                pos.y = ballRadius;
                if (Velocity.y < -0.6f)
                {
                    Velocity = new Vector3(Velocity.x, -Velocity.y * bounceRestitution, Velocity.z);
                }
                else
                {
                    Velocity = new Vector3(Velocity.x, 0f, Velocity.z);
                }
            }

            // Visual spin roll
            if (Velocity.sqrMagnitude > 0.01f)
            {
                Vector3 rollAxis = Vector3.Cross(Vector3.up, Velocity).normalized;
                float angleDeg = (Velocity.magnitude * dt / ballRadius) * Mathf.Rad2Deg;
                transform.Rotate(rollAxis, angleDeg, Space.World);
            }

            transform.position = pos;
            EvaluateBoundaries(pos);
        }

        private void EvaluateBoundaries(Vector3 pos)
        {
            bool insideGoalMouthZ = Mathf.Abs(pos.z) <= goalHalfWidth;
            bool underCrossbar = pos.y <= goalHeight;

            if (pos.x > halfLength && insideGoalMouthZ && underCrossbar)
            {
                OnGoalScored?.Invoke(0); // Home attacks +X
                return;
            }

            if (pos.x < -halfLength && insideGoalMouthZ && underCrossbar)
            {
                OnGoalScored?.Invoke(1); // Away attacks -X
                return;
            }

            if (Mathf.Abs(pos.x) > halfLength || Mathf.Abs(pos.z) > halfWidth)
            {
                OnOutOfBounds?.Invoke(pos, LastTouchTeamIndex);
            }
        }
    }
}
