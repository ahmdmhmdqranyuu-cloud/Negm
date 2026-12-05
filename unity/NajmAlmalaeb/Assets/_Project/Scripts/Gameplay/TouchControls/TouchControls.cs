using System;
using UnityEngine;
using UnityEngine.EventSystems;

namespace NajmAlmalaeb.Gameplay.TouchControls
{
    /// <summary>
    /// 360-degree circular analog joystick (Left Side). No D-Pad or directional arrows.
    /// </summary>
    public sealed class CircularAnalogStick : MonoBehaviour, IPointerDownHandler, IDragHandler, IPointerUpHandler
    {
        [SerializeField] private RectTransform backgroundRing;
        [SerializeField] private RectTransform knobHandle;
        [SerializeField] private float maxRadiusPx = 92f;
        [SerializeField, Range(0.05f, 0.35f)] private float deadZone = 0.1f;
        [SerializeField, Range(0.6f, 1.5f)] private float sensitivity = 1.0f;

        public Vector2 Axis { get; private set; }
        private int _activePointerId = -1;

        public void SetSensitivity(float value) => sensitivity = Mathf.Clamp(value, 0.6f, 1.5f);

        public void OnPointerDown(PointerEventData eventData)
        {
            if (_activePointerId != -1) return;
            _activePointerId = eventData.pointerId;
            UpdateKnob(eventData);
        }

        public void OnDrag(PointerEventData eventData)
        {
            if (eventData.pointerId != _activePointerId) return;
            UpdateKnob(eventData);
        }

        public void OnPointerUp(PointerEventData eventData)
        {
            if (eventData.pointerId != _activePointerId) return;
            _activePointerId = -1;
            Axis = Vector2.zero;
            if (knobHandle != null) knobHandle.anchoredPosition = Vector2.zero;
        }

        private void UpdateKnob(PointerEventData eventData)
        {
            if (backgroundRing == null) return;
            RectTransformUtility.ScreenPointToLocalPointInRectangle(
                backgroundRing, eventData.position, eventData.pressEventCamera, out Vector2 localPos);

            Vector2 clamped = Vector2.ClampMagnitude(localPos, maxRadiusPx);
            if (knobHandle != null) knobHandle.anchoredPosition = clamped;

            Vector2 normalized = clamped / maxRadiusPx;
            float mag = normalized.magnitude;
            if (mag < deadZone)
            {
                Axis = Vector2.zero;
            }
            else
            {
                float remapped = Mathf.Clamp01(((mag - deadZone) / (1f - deadZone)) * sensitivity);
                Axis = normalized.normalized * remapped;
            }
        }
    }

    /// <summary>
    /// PlayStation-inspired geometric 4-button pad (Triangle, Circle, Cross, Square) + L1/R1/L2.
    /// </summary>
    public sealed class PlayStationActionPad : MonoBehaviour, IPlayerInputSource
    {
        [SerializeField] private CircularAnalogStick leftStick;

        private MatchActionButtons _held;
        private MatchActionButtons _pressed;
        private MatchActionButtons _released;
        private float _circleHoldSeconds;

        public void SetButtonPressed(MatchActionButtons button, bool isDown)
        {
            if (isDown)
            {
                if ((_held & button) == 0) _pressed |= button;
                _held |= button;
            }
            else
            {
                if ((_held & button) != 0) _released |= button;
                _held &= ~button;
            }
        }

        private void Update()
        {
            if ((_held & MatchActionButtons.CircleShootOrTackle) != 0)
            {
                _circleHoldSeconds += Time.deltaTime;
            }
            else
            {
                _circleHoldSeconds = 0f;
            }
        }

        public PlayerInputCommand SampleCommand(uint tick, byte teamIndex)
        {
            var cmd = new PlayerInputCommand
            {
                Tick = tick,
                TeamIndex = teamIndex,
                MoveAxis = leftStick != null ? leftStick.Axis : Vector2.zero,
                HeldButtons = _held,
                PressedThisTick = _pressed,
                ReleasedThisTick = _released,
                HoldChargeSeconds = _circleHoldSeconds
            };
            cmd.ClampAndSanitize();
            _pressed = MatchActionButtons.None;
            _released = MatchActionButtons.None;
            return cmd;
        }
    }
}
