// Behaviour for the display screen.

import { setConnection } from "/shared/live.js";
import { renderState, flash, renderSoundButton, renderFullscreenButton } from "./render.js";
import { announce, isSoundReady, isSoundWanted, enableSound, disableSound } from "./sound.js";

async function toggleSound() {
  if (isSoundReady()) disableSound();
  else await enableSound();
  renderSoundButton();
}

export const domActions = {
  onClick: async (event) => {
    const action = event.target.closest("[data-action]")?.dataset.action;

    if (action === "toggle-sound") return toggleSound();

    // Full screen for a waiting-room TV. Esc (or the button) leaves it.
    if (action === "fullscreen") {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen?.();
      return renderFullscreenButton();
    }

    // After a reload the sound choice is remembered, but the browser needs one
    // click on the page before it lets audio play: any click unlocks it.
    if (isSoundWanted() && !isSoundReady()) {
      await enableSound();
      renderSoundButton();
    }
  }
};

export const wsActions = {
  onOpen: () => setConnection("live"),
  onClose: () => setConnection("reconnecting"),

  // Every message carries the whole public state. `event` says what just
  // changed; it is null for the snapshot sent on connect (e.g. after a refresh),
  // so reconnecting never replays the sound.
  onState: (payload) => {
    renderState(payload);
    if (payload.event?.kind === "called" && payload.event.appointment) {
      flash();
      announce(payload.event.appointment);
    }
  }
};
