// Behaviour for the display screen.

import { setConnection } from "/shared/live.js";
import { renderState, flash, renderSoundButton } from "./render.js";
import { announce, isSoundOn, setSound } from "./sound.js";

export const domActions = {
  onClick: (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;

    if (button.dataset.action === "toggle-sound") {
      const on = !isSoundOn();
      setSound(on);
      renderSoundButton(on);
    }

    // Full screen for a waiting-room TV. Press Esc (or click again) to leave.
    if (button.dataset.action === "fullscreen") {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen?.();
    }
  }
};

export const wsActions = {
  onOpen: () => setConnection(true),
  onClose: () => setConnection(false),

  // Every message carries the full state. `event` says what just changed;
  // it is null for the snapshot sent on connect (e.g. after a refresh),
  // so reconnecting never replays the sound.
  onState: (payload) => {
    renderState(payload);
    if (payload.event?.kind === "called") {
      flash();
      announce(payload.event.appointment);
    }
  }
};
