using System;
using System.Threading.Tasks;
using Unity.Services.Authentication;
using Unity.Services.Core;
using UnityEngine;

namespace NajmAlmalaeb.Networking
{
    public enum ConnectionStatus
    {
        Offline,
        InitializingServices,
        Ready,
        Matchmaking,
        InMatch,
        Reconnecting,
        Error
    }

    /// <summary>
    /// Coordinates Unity Authentication, Sessions, Lobby, Matchmaker, and Relay initialization.
    /// Offline career & quick match never block on this service.
    /// </summary>
    public sealed class OnlineManager : MonoBehaviour
    {
        public ConnectionStatus Status { get; private set; } = ConnectionStatus.Offline;
        public string PlayerId { get; private set; }

        public event Action<ConnectionStatus> OnStatusChanged;

        public async Task<bool> InitializeOnlineServicesAsync()
        {
            if (Status == ConnectionStatus.Ready) return true;

            SetStatus(ConnectionStatus.InitializingServices);
            try
            {
                if (UnityServices.State != ServicesInitializationState.Initialized)
                {
                    await UnityServices.InitializeAsync();
                }

                if (!AuthenticationService.Instance.IsSignedIn)
                {
                    await AuthenticationService.Instance.SignInAnonymouslyAsync();
                }

                PlayerId = AuthenticationService.Instance.PlayerId;
                SetStatus(ConnectionStatus.Ready);
                return true;
            }
            catch (Exception ex)
            {
                Debug.LogWarning($"[Najm.Networking] Online services unavailable, staying offline-ready: {ex.Message}");
                SetStatus(ConnectionStatus.Error);
                return false;
            }
        }

        private void SetStatus(ConnectionStatus next)
        {
            Status = next;
            OnStatusChanged?.Invoke(next);
        }
    }
}
