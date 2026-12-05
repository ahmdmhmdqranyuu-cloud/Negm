using UnityEngine;
using NajmAlmalaeb.Gameplay.FootballPhysics;

namespace NajmAlmalaeb.Gameplay.PlayerController
{
    public sealed class FootballPlayerAgent : MonoBehaviour
    {
        [Header("Identity")]
        public int PlayerId;
        public byte TeamIndex;
        public bool IsGoalkeeper;
        public float BaseSpeed = 7.4f;
        public float SprintMultiplier = 1.32f;

        public float Stamina { get; private set; } = 1.0f;
        public Vector3 Velocity { get; private set; }
        public bool HasBallPossession { get; set; }

        public void ApplyMovement(Vector2 moveAxis, bool sprint, bool jockey, float dt)
        {
            Vector3 desiredDir = new(moveAxis.x, 0f, moveAxis.y);
            float speed = BaseSpeed;

            if (sprint && Stamina > 0.05f && desiredDir.sqrMagnitude > 0.01f)
            {
                speed *= SprintMultiplier;
                Stamina = Mathf.Max(0f, Stamina - dt * 0.18f);
            }
            else
            {
                Stamina = Mathf.Min(1f, Stamina + dt * 0.12f);
            }

            if (jockey) speed *= 0.72f;

            Vector3 targetVel = desiredDir * speed;
            Velocity = Vector3.Lerp(Velocity, targetVel, 1f - Mathf.Exp(-14f * dt));
            transform.position += Velocity * dt;

            if (Velocity.sqrMagnitude > 0.05f)
            {
                Quaternion look = Quaternion.LookRotation(Velocity.normalized, Vector3.up);
                transform.rotation = Quaternion.Slerp(transform.rotation, look, 1f - Mathf.Exp(-16f * dt));
            }
        }

        public void ExecuteKick(BallController ball, Vector3 direction, float power, float loft)
        {
            if (ball == null) return;
            Vector3 vel = direction.normalized * power + Vector3.up * loft;
            Vector3 spin = new(0f, direction.x * 2.5f, 0f);
            ball.ApplyKick(vel, spin, TeamIndex, PlayerId);
            HasBallPossession = false;
        }
    }
}
