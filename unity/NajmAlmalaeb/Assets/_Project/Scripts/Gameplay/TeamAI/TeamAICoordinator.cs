using UnityEngine;
using NajmAlmalaeb.Gameplay.FormationSystem;
using NajmAlmalaeb.Gameplay.PlayerController;

namespace NajmAlmalaeb.Gameplay.TeamAI
{
    public sealed class TeamAICoordinator : MonoBehaviour
    {
        [SerializeField] private byte teamIndex;
        [SerializeField] private FormationShape formation = FormationShape.F433;
        [SerializeField] private FootballPlayerAgent[] squadAgents = new FootballPlayerAgent[11];

        public void StepTeamAI(
            int humanControlledIndex,
            Vector3 ballPosition,
            bool teamHasPossession,
            float dt)
        {
            for (int i = 0; i < squadAgents.Length; i++)
            {
                FootballPlayerAgent agent = squadAgents[i];
                if (agent == null || i == humanControlledIndex) continue;

                if (agent.IsGoalkeeper)
                {
                    StepGoalkeeper(agent, ballPosition, dt);
                    continue;
                }

                Vector3 slot = FormationPresets.GetTacticalSlotWorld(formation, i, teamIndex, ballPosition);
                if (teamHasPossession)
                {
                    // Attacking support push
                    slot.x += teamIndex == 0 ? 7f : -7f;
                }

                Vector3 toTarget = slot - agent.transform.position;
                toTarget.y = 0f;
                Vector2 move = toTarget.magnitude > 0.65f
                    ? new Vector2(toTarget.normalized.x, toTarget.normalized.z) * 0.78f
                    : Vector2.zero;

                agent.ApplyMovement(move, sprint: toTarget.magnitude > 10f, jockey: false, dt);
            }
        }

        private void StepGoalkeeper(FootballPlayerAgent gk, Vector3 ballPosition, float dt)
        {
            float goalX = teamIndex == 0 ? -50.2f : 50.2f;
            float targetZ = Mathf.Clamp(ballPosition.z * 0.35f, -3.2f, 3.2f);
            Vector3 targetPos = new(goalX, 0f, targetZ);
            Vector3 delta = targetPos - gk.transform.position;
            delta.y = 0f;

            Vector2 move = delta.magnitude > 0.25f
                ? new Vector2(delta.normalized.x, delta.normalized.z) * 0.9f
                : Vector2.zero;
            gk.ApplyMovement(move, sprint: false, jockey: true, dt);
        }
    }
}
