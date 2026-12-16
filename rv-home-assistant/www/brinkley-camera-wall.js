// Camera wall. The list of cameras lives in cameras.yaml, not in this file.
class BrinkleyCameraWall extends HTMLElement {
  setConfig(config) {
    this._config = config || {};
  }

  getCardSize() {
    return 8;
  }

  set hass(hass) {
    this._hass = hass;
    const subs = Object.values(hass.states)
      .filter((state) => state.attributes && state.attributes.brinkley_role === "sub")
      .sort((a, b) =>
        String(a.attributes.brinkley_name || a.entity_id).localeCompare(
          String(b.attributes.brinkley_name || b.entity_id)
        )
      );
    const key = subs.map((state) => state.entity_id).join("|");
    if (!this._mode) this._mode = "wall";
    if (this._mode === "wall") {
      if (key !== this._key) {
        this._key = key;
        this._subs = subs;
        this._drawWall();
      } else if (this._cards) {
        for (const card of this._cards) card.hass = hass;
      }
    } else if (this._stage) {
      this._stage.hass = hass;
      this._paintControls();
    }
  }

  connectedCallback() {
    if (!this._root) {
      this._root = document.createElement("div");
      this._root.className = "bcw";
      this.appendChild(this._root);
      const style = document.createElement("style");
      style.textContent = `
        .bcw { color: var(--primary-text-color, #e8eef7); }
        .bcw-wall {
          height: calc(100dvh - 188px);
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
          grid-auto-rows: minmax(150px, 1fr);
          gap: 8px;
          overflow: auto;
        }
        .bcw-tile { position: relative; min-height: 0; height: 100%; }
        .bcw-tile hui-picture-entity-card, .bcw-stage hui-picture-entity-card { display: block; height: 100%; }
        .bcw-tile ha-card, .bcw-stage ha-card { height: 100%; }
        .bcw-pad .bcw-btn { width: 100%; }
        .bcw-hit {
          position: absolute; inset: 0; border: 0; background: transparent;
          width: 100%; cursor: pointer;
        }
        .bcw-empty {
          padding: 28px 8px; font-size: 20px; line-height: 1.4;
          color: var(--secondary-text-color, #9aa8bd);
        }
        .bcw-full {
          height: calc(100dvh - 188px);
          display: flex; flex-direction: column; gap: 8px;
        }
        .bcw-bar { display: flex; gap: 8px; align-items: center; }
        .bcw-back, .bcw-btn {
          min-height: 64px; border-radius: 16px;
          border: 1px solid var(--ha-card-border-color, #2c3648);
          background: var(--card-background-color, #1c2330);
          color: var(--primary-text-color, #e8eef7);
          font-size: 18px; font-weight: 700; padding: 0 16px;
        }
        .bcw-back { min-width: 110px; }
        .bcw-title { font-size: 28px; font-weight: 750; margin-left: 8px; }
        .bcw-stage { flex: 1; min-height: 220px; }
        .bcw-controls { display: flex; flex-wrap: wrap; gap: 8px; }
        .bcw-pad {
          display: grid;
          grid-template-columns: 88px 88px 88px;
          grid-template-areas: ". up ." "left down right";
          gap: 8px;
        }
        .bcw-pad .up { grid-area: up; }
        .bcw-pad .left { grid-area: left; }
        .bcw-pad .down { grid-area: down; }
        .bcw-pad .right { grid-area: right; }
        .bcw-ask {
          display: flex; gap: 8px; align-items: center; flex-wrap: wrap;
          font-size: 18px;
        }
      `;
      this.appendChild(style);
    }
  }

  async _drawWall() {
    const token = (this._token = (this._token || 0) + 1);
    this._cards = [];
    this._stage = null;
    if (!this._root) this.connectedCallback();
    this._root.replaceChildren();
    const subs = this._subs || [];
    if (!subs.length) {
      const empty = document.createElement("div");
      empty.className = "bcw-empty";
      empty.textContent =
        "No cameras yet. Add one in cameras.yaml, then restart Home Assistant.";
      this._root.appendChild(empty);
      return;
    }
    const helpers = await window.loadCardHelpers();
    if (token !== this._token || this._mode !== "wall") return;
    const wall = document.createElement("div");
    wall.className = "bcw-wall";
    for (const state of subs) {
      const card = await helpers.createCardElement({
        type: "picture-entity",
        entity: state.entity_id,
        camera_view: "live",
        show_name: true,
        show_state: false,
        fit_mode: "cover",
        tap_action: { action: "none" },
      });
      card.hass = this._hass;
      this._cards.push(card);
      const tile = document.createElement("div");
      tile.className = "bcw-tile";
      tile.appendChild(card);
      const hit = document.createElement("button");
      hit.className = "bcw-hit";
      hit.type = "button";
      hit.setAttribute(
        "aria-label",
        state.attributes.brinkley_name || state.entity_id
      );
      hit.addEventListener("click", () => this._open(state));
      tile.appendChild(hit);
      wall.appendChild(tile);
    }
    if (token !== this._token) return;
    this._root.appendChild(wall);
  }

  async _open(state) {
    const token = (this._token = (this._token || 0) + 1);
    this._mode = "full";
    this._current = state;
    this._cards = [];
    if (!this._root) this.connectedCallback();
    this._root.replaceChildren();
    const full = document.createElement("div");
    full.className = "bcw-full";
    const bar = document.createElement("div");
    bar.className = "bcw-bar";
    const back = document.createElement("button");
    back.className = "bcw-back";
    back.type = "button";
    back.textContent = "Back";
    back.addEventListener("click", () => {
      this._mode = "wall";
      this._key = "";
      this.hass = this._hass;
    });
    const title = document.createElement("div");
    title.className = "bcw-title";
    title.textContent = state.attributes.brinkley_name || "Camera";
    bar.append(back, title);
    const stage = document.createElement("div");
    stage.className = "bcw-stage";
    const controls = document.createElement("div");
    controls.className = "bcw-controls";
    this._controls = controls;
    full.append(bar, stage, controls);
    this._root.appendChild(full);
    const helpers = await window.loadCardHelpers();
    if (token !== this._token || this._mode !== "full") return;
    const card = await helpers.createCardElement({
      type: "picture-entity",
      entity: state.attributes.brinkley_main,
      camera_view: "live",
      show_name: false,
      show_state: false,
      fit_mode: "contain",
      tap_action: { action: "none" },
    });
    card.hass = this._hass;
    this._stage = card;
    stage.appendChild(card);
    this._paintControls();
  }

  _paintControls() {
    const box = this._controls;
    const state = this._current;
    if (!box || !state || !this._hass) return;
    box.replaceChildren();
    const attr = state.attributes;
    if (attr.brinkley_talk) {
      box.appendChild(
        this._button("Talk", () => this._moreInfo(attr.brinkley_main))
      );
    }
    if (attr.brinkley_siren) {
      box.appendChild(
        this._button("Siren", () =>
          this._ask("Sound the siren?", () =>
            this._hass.callService("button", "press", {
              entity_id: attr.brinkley_siren,
            })
          )
        )
      );
      box.appendChild(
        this._button("Stop siren", () =>
          this._hass.callService("button", "press", {
            entity_id: attr.brinkley_siren_stop,
          })
        )
      );
    }
    if (attr.brinkley_privacy) {
      const sw = this._hass.states[attr.brinkley_privacy];
      const covered = sw && sw.state === "on";
      box.appendChild(
        this._button(covered ? "Privacy is on" : "Privacy", () => {
          const text = covered
            ? "Turn privacy off? The picture comes back."
            : "Turn privacy on? This camera goes dark.";
          this._ask(text, () =>
            this._hass.callService("switch", covered ? "turn_off" : "turn_on", {
              entity_id: attr.brinkley_privacy,
            })
          );
        })
      );
    }
    const moves = [
      ["up", attr.brinkley_up, "Up"],
      ["left", attr.brinkley_left, "Left"],
      ["down", attr.brinkley_down, "Down"],
      ["right", attr.brinkley_right, "Right"],
    ].filter((row) => row[1]);
    if (moves.length) {
      const pad = document.createElement("div");
      pad.className = "bcw-pad";
      for (const [place, entity, label] of moves) {
        const button = this._button(label, () =>
          this._hass.callService("button", "press", { entity_id: entity })
        );
        button.classList.add(place);
        pad.appendChild(button);
      }
      box.appendChild(pad);
    }
  }

  _button(label, onClick) {
    const button = document.createElement("button");
    button.className = "bcw-btn";
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", onClick);
    return button;
  }

  _ask(text, onYes) {
    const box = this._controls;
    if (!box) return;
    const row = document.createElement("div");
    row.className = "bcw-ask";
    const label = document.createElement("div");
    label.textContent = text;
    const yes = this._button("Yes", () => {
      onYes();
      this._paintControls();
    });
    const no = this._button("No", () => this._paintControls());
    row.append(label, yes, no);
    box.replaceChildren(row);
  }

  _moreInfo(entityId) {
    const event = new Event("hass-more-info", { bubbles: true, composed: true });
    event.detail = { entityId };
    this.dispatchEvent(event);
  }
}

customElements.define("brinkley-camera-wall", BrinkleyCameraWall);
window.customCards = window.customCards || [];
window.customCards.push({
  type: "brinkley-camera-wall",
  name: "Brinkley camera wall",
  description: "Live grid of the cameras in cameras.yaml",
});
