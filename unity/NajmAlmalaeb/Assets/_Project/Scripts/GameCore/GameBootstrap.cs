using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace NajmAlmalaeb.Core
{
    public enum GraphicsPresetLevel
    {
        Low = 0,
        Medium = 1,
        High = 2
    }

    public enum MatchModeType
    {
        OfflineQuickMatch,
        OfflineCareer,
        OfflineTournament,
        OfflinePractice,
        OnlineCasualRelay,
        OnlineRankedDedicated
    }

    public sealed class ServiceLocator
    {
        private readonly Dictionary<Type, object> _services = new();

        public void Register<T>(T instance) where T : class
        {
            if (instance == null) throw new ArgumentNullException(nameof(instance));
            _services[typeof(T)] = instance;
        }

        public T Resolve<T>() where T : class
        {
            if (_services.TryGetValue(typeof(T), out var service))
            {
                return (T)service;
            }
            throw new InvalidOperationException($"Service {typeof(T).Name} is not registered.");
        }

        public bool TryResolve<T>(out T service) where T : class
        {
            if (_services.TryGetValue(typeof(T), out var raw))
            {
                service = (T)raw;
                return true;
            }
            service = null;
            return false;
        }

        public void Clear() => _services.Clear();
    }

    public sealed class GraphicsQualityPresetManager : MonoBehaviour
    {
        [Header("URP Pipeline Presets")]
        [SerializeField] private UniversalRenderPipelineAsset lowPreset;
        [SerializeField] private UniversalRenderPipelineAsset mediumPreset;
        [SerializeField] private UniversalRenderPipelineAsset highPreset;

        public GraphicsPresetLevel CurrentPreset { get; private set; } = GraphicsPresetLevel.Medium;

        public void ApplyPreset(GraphicsPresetLevel level)
        {
            CurrentPreset = level;
            UniversalRenderPipelineAsset selected = level switch
            {
                GraphicsPresetLevel.Low => lowPreset,
                GraphicsPresetLevel.High => highPreset,
                _ => mediumPreset
            };

            QualitySettings.SetQualityLevel((int)level, true);
            if (selected != null)
            {
                GraphicsSettings.defaultRenderPipeline = selected;
                QualitySettings.renderPipeline = selected;
            }

            // Target stable 30 FPS on entry/mid Android, optional 60 FPS on High preset.
            Application.targetFrameRate = level == GraphicsPresetLevel.High ? 60 : 30;
            ScalableBufferManager.ResizeBuffers(
                level == GraphicsPresetLevel.Low ? 0.78f : 1.0f,
                level == GraphicsPresetLevel.Low ? 0.78f : 1.0f
            );
        }
    }

    public sealed class GameBootstrap : MonoBehaviour
    {
        public static ServiceLocator Services { get; } = new();

        [SerializeField] private GraphicsQualityPresetManager qualityManager;

        private void Awake()
        {
            DontDestroyOnLoad(gameObject);
            if (qualityManager != null)
            {
                Services.Register(qualityManager);
                qualityManager.ApplyPreset(GraphicsPresetLevel.Medium);
            }
        }
    }
}
