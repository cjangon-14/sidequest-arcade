import { h } from "./dom.js";
import { icons, logoMark } from "./icons.js";
import { getTheme, toggleTheme } from "./theme.js";
import { setSound, soundEnabled } from "./sound.js";

function toggle(onToggle, state) {
  const button = h("button", { class: "icon-btn", type: "button" });
  const sync = () => {
    const { icon, text } = state();
    button.innerHTML = icon;
    button.setAttribute("aria-label", text);
    button.title = text;
  };
  button.addEventListener("click", () => { onToggle(); sync(); });
  sync();
  return button;
}

export const settingsButtons = () =>
  h("div", { class: "site-tools" },
    toggle(() => setSound(!soundEnabled()), () =>
      soundEnabled() ? { icon: icons.soundOn, text: "Turn sound off" } : { icon: icons.soundOff, text: "Turn sound on" }),
    toggle(toggleTheme, () =>
      getTheme() === "dark" ? { icon: icons.sun, text: "Use light theme" } : { icon: icons.moon, text: "Use dark theme" }),
  );

export const logo = (root) =>
  h("a", { class: "logo", href: root, "aria-label": "SideQuest home", html: `${logoMark}<span>SideQuest</span>` });
