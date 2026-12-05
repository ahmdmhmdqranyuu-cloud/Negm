using NUnit.Framework;
using UnityEngine;
using NajmAlmalaeb.Gameplay;
using NajmAlmalaeb.Gameplay.FormationSystem;

namespace NajmAlmalaeb.Tests
{
    public sealed class MatchPhase1Tests
    {
        [Test]
        public void PlayerInputCommand_ClampsAnalogMagnitudeAndCharge()
        {
            var cmd = new PlayerInputCommand
            {
                MoveAxis = new Vector2(3.5f, -4.0f),
                HoldChargeSeconds = 9.0f
            };
            cmd.ClampAndSanitize();

            Assert.LessOrEqual(cmd.MoveAxis.magnitude, 1.0001f);
            Assert.AreEqual(1.5f, cmd.HoldChargeSeconds);
        }

        [Test]
        public void Formation433_All11PlayersStayWithinPitchBounds()
        {
            var ballPos = new Vector3(40f, 0.11f, -20f);
            for (int team = 0; team <= 1; team++)
            {
                for (int i = 0; i < 11; i++)
                {
                    Vector3 pos = FormationPresets.GetTacticalSlotWorld(FormationShape.F433, i, team, ballPos);
                    Assert.GreaterOrEqual(pos.x, -52f);
                    Assert.LessOrEqual(pos.x, 52f);
                    Assert.GreaterOrEqual(pos.z, -34f);
                    Assert.LessOrEqual(pos.z, 34f);
                }
            }
        }
    }
}
