using UnityEngine;

namespace NajmAlmalaeb.Gameplay.FormationSystem
{
    public enum FormationShape
    {
        F433 = 0,
        F442 = 1
    }

    public static class FormationPresets
    {
        // Normalized positions in own half/thirds: x in [-1..1] along pitch length, z in [-1..1] across pitch width.
        // Home team attacks +X; Away team mirrors X.
        private static readonly Vector2[] Base433 =
        {
            new(-0.94f,  0.00f), // 0: GK
            new(-0.62f, -0.68f), // 1: LB
            new(-0.66f, -0.24f), // 2: LCB
            new(-0.66f,  0.24f), // 3: RCB
            new(-0.62f,  0.68f), // 4: RB
            new(-0.34f, -0.45f), // 5: LCM
            new(-0.40f,  0.00f), // 6: CDM
            new(-0.34f,  0.45f), // 7: RCM
            new(-0.08f, -0.64f), // 8: LW
            new(-0.04f,  0.00f), // 9: ST
            new(-0.08f,  0.64f), // 10: RW
        };

        private static readonly Vector2[] Base442 =
        {
            new(-0.94f,  0.00f),
            new(-0.64f, -0.68f),
            new(-0.68f, -0.24f),
            new(-0.68f,  0.24f),
            new(-0.64f,  0.68f),
            new(-0.32f, -0.68f),
            new(-0.36f, -0.22f),
            new(-0.36f,  0.22f),
            new(-0.32f,  0.68f),
            new(-0.06f, -0.24f),
            new(-0.06f,  0.24f),
        };

        public static Vector3 GetTacticalSlotWorld(
            FormationShape shape,
            int playerIndex,
            int teamIndex,
            Vector3 ballPosition,
            float halfLength = 52f,
            float halfWidth = 34f)
        {
            Vector2[] table = shape == FormationShape.F442 ? Base442 : Base433;
            Vector2 n = table[Mathf.Clamp(playerIndex, 0, 10)];

            float dir = teamIndex == 0 ? 1f : -1f;
            float baseX = n.x * halfLength * dir;
            float baseZ = n.y * halfWidth * dir;

            // Dynamic team push/compactness following ball X (GK stays near goal line)
            float ballShiftX = playerIndex == 0 ? 0f : ballPosition.x * 0.34f;
            float ballShiftZ = playerIndex == 0 ? 0f : ballPosition.z * 0.22f;

            return new Vector3(
                Mathf.Clamp(baseX + ballShiftX, -halfLength + 1.5f, halfLength - 1.5f),
                0f,
                Mathf.Clamp(baseZ + ballShiftZ, -halfWidth + 1.5f, halfWidth - 1.5f)
            );
        }
    }
}
