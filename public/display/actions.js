// Behaviour for the display screen.

import { setConnection } from "/shared/live.js";
import { renderState, flash, renderSoundButton } from "./render.js";
import { announce, isSoundOn, setSound } from "./sound.js";

export const domActions = {
  onClick: (event) => {
    if (!event.target.closest('[data-action="toggle-sound"]')) return;
    const on = !isSoundOn();
    setSound(on);
    renderSoundButton(on);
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
