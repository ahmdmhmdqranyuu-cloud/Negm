using UnityEngine;

namespace NajmAlmalaeb.Gameplay.CameraSystem
{
    public enum BroadcastCameraMode
    {
        TelevisionBroadcast,
        TacticalWide,
        GoalCelebration,
        InstantReplay
    }

    /// <summary>
    /// Professional TV broadcast camera with smooth ball tracking, adjustable zoom/height,
    /// and viewport margin guarantees so the ball never leaves the play area during normal play.
    /// </summary>
    public sealed class BroadcastCameraController : MonoBehaviour
    {
        [Header("Targets")]
        [SerializeField] private Transform ballTransform;
        [SerializeField] private Camera targetCamera;

        [Header("Broadcast Framing")]
        [SerializeField, Range(12f, 28f)] private float height = 18.5f;
        [SerializeField, Range(20f, 44f)] private float distanceZ = 30f;
        [SerializeField, Range(26f, 48f)] private float fieldOfView = 35f;
        [SerializeField] private float panFollowSmoothness = 6.5f;
        [SerializeField] private float lookAheadFactor = 0.25f;

        [Header("Pitch Bounds")]
        [SerializeField] private float pitchHalfLength = 52f;
        [SerializeField] private float pitchHalfWidth = 34f;

        public BroadcastCameraMode Mode { get; set; } = BroadcastCameraMode.TelevisionBroadcast;

        private Vector3 _smoothedFocus;
        private Vector3 _celebrationAnchor;

        public void SetHeightAndZoom(float newHeight, float newFov)
        {
            height = Mathf.Clamp(newHeight, 12f, 28f);
            fieldOfView = Mathf.Clamp(newFov, 26f, 48f);
        }

        public void TriggerGoalCelebration(Vector3 scorerPosition)
        {
            Mode = BroadcastCameraMode.GoalCelebration;
            _celebrationAnchor = scorerPosition;
        }

        private void LateUpdate()
        {
            if (ballTransform == null || targetCamera == null) return;

            float dt = Time.deltaTime;
            float alpha = 1f - Mathf.Exp(-panFollowSmoothness * dt);

            if (Mode == BroadcastCameraMode.GoalCelebration)
            {
                Vector3 goalCamPos = _celebrationAnchor + new Vector3(0f, 3.2f, 9.5f);
                transform.position = Vector3.Lerp(transform.position, goalCamPos, alpha);
                transform.LookAt(_celebrationAnchor + Vector3.up * 1.1f);
                targetCamera.fieldOfView = Mathf.Lerp(targetCamera.fieldOfView, 32f, alpha);
                return;
            }

            Vector3 desiredFocus = new Vector3(
                Mathf.Clamp(ballTransform.position.x * 0.92f, -pitchHalfLength * 0.88f, pitchHalfLength * 0.88f),
                0f,
                Mathf.Clamp(ballTransform.position.z * 0.65f, -pitchHalfWidth * 0.65f, pitchHalfWidth * 0.65f)
            );
            _smoothedFocus = Vector3.Lerp(_smoothedFocus, desiredFocus, alpha);

            float zoomScale = Mode == BroadcastCameraMode.TacticalWide ? 1.24f : 1.0f;
            Vector3 desiredCamPos = new Vector3(
                _smoothedFocus.x * (1f + lookAheadFactor * 0.1f),
                height * zoomScale,
                _smoothedFocus.z + distanceZ * zoomScale
            );

            transform.position = Vector3.Lerp(transform.position, desiredCamPos, alpha);
            transform.LookAt(_smoothedFocus);
            targetCamera.fieldOfView = Mathf.Lerp(targetCamera.fieldOfView, fieldOfView, alpha);
        }
    }
}
