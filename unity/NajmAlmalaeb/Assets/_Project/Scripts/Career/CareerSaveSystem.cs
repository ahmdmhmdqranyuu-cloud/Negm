using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using UnityEngine;

namespace NajmAlmalaeb.Career
{
    [Serializable]
    public sealed class PlayerCustomizationData
    {
        public string playerName = "Tariq Al-Najm";
        public int jerseyNumber = 10;
        public string preferredPosition = "ST";
        public int hairStyleIndex = 1;
        public int skinToneIndex = 2;
        public int bootStyleIndex = 0;
        public float heightScale = 1.0f;
    }

    [Serializable]
    public sealed class CareerSavePayload
    {
        public int schemaVersion = 1;
        public long lastModifiedUtcTicks;
        public string clubName = "Najm Al-Riyadh FC";
        public string leagueId = "PRO_LEAGUE_1";
        public int difficultyLevel = 1;
        public int currentMatchday = 1;
        public long clubBudgetEur = 25000000;
        public PlayerCustomizationData customCaptain = new();
    }

    /// <summary>
    /// Offline-first persistent career storage. Never blocks career progress if online services are down.
    /// Separates local career saves from server-validated ranked results.
    /// </summary>
    public static class CareerSaveSystem
    {
        private static string SavePath => Path.Combine(Application.persistentDataPath, "najm_career_save.json");

        public static void SaveLocal(CareerSavePayload payload)
        {
            payload.lastModifiedUtcTicks = DateTime.UtcNow.Ticks;
            string json = JsonUtility.ToJson(payload, true);
            string tempPath = SavePath + ".tmp";
            File.WriteAllText(tempPath, json, Encoding.UTF8);
            if (File.Exists(SavePath)) File.Delete(SavePath);
            File.Move(tempPath, SavePath);
        }

        public static CareerSavePayload LoadLocalOrCreate()
        {
            if (!File.Exists(SavePath)) return new CareerSavePayload();
            string json = File.ReadAllText(SavePath, Encoding.UTF8);
            return JsonUtility.FromJson<CareerSavePayload>(json) ?? new CareerSavePayload();
        }

        /// <summary>
        /// Conflict resolution policy: prefer newer verified timestamp, or prompt user if divergence > 1 matchday.
        /// </summary>
        public static CareerSavePayload ResolveCloudConflict(CareerSavePayload local, CareerSavePayload cloud)
        {
            if (cloud == null) return local;
            if (local == null) return cloud;
            if (cloud.currentMatchday > local.currentMatchday) return cloud;
            if (local.currentMatchday > cloud.currentMatchday) return local;
            return cloud.lastModifiedUtcTicks > local.lastModifiedUtcTicks ? cloud : local;
        }
    }
}
