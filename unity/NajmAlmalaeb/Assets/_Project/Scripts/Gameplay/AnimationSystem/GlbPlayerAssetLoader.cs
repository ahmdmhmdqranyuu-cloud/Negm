using System;
using System.IO;
using UnityEngine;

namespace NajmAlmalaeb.Gameplay.AnimationSystem
{
    /// <summary>
    /// Phase 7 GLB Asset Integration contract for Unity 6.
    /// Loads licensed realistic GLB/GLTF player & ball models (e.g., via com.unity.cloud.gltfast),
    /// binds Humanoid AnimatorOverrideController clips, and applies dynamic team kit colors.
    /// </summary>
    public sealed class GlbPlayerAssetLoader : MonoBehaviour
    {
        [Header("Asset Paths (StreamingAssets / Addressables)")]
        [SerializeField] private string playerGlbRelativePath = "Models/Players/footballer_rigged.glb";
        [SerializeField] private string ballGlbRelativePath = "Models/Ball/match_ball.glb";
        [SerializeField] private RuntimeAnimatorController footballAnimatorController;

        private static readonly int KitPrimaryColorId = Shader.PropertyToID("_BaseColor");

        public bool ValidateLocalGlbExists(string relativePath)
        {
            string fullPath = Path.Combine(Application.streamingAssetsPath, relativePath);
            return File.Exists(fullPath);
        }

        public void ApplyTeamKitColor(Renderer[] renderers, Color primaryKitColor)
        {
            if (renderers == null) return;
            var mpb = new MaterialPropertyBlock();
            foreach (Renderer r in renderers)
            {
                if (r == null) continue;
                if (r.name.Contains("Jersey", StringComparison.OrdinalIgnoreCase) ||
                    r.name.Contains("Kit", StringComparison.OrdinalIgnoreCase))
                {
                    r.GetPropertyBlock(mpb);
                    mpb.SetColor(KitPrimaryColorId, primaryKitColor);
                    r.SetPropertyBlock(mpb);
                }
            }
        }
    }
}
