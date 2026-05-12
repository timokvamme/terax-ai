import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/700.css";
import "@xterm/xterm/css/xterm.css";
import "./styles/globals.css";

import {
  currentMonitor,
  getCurrentWindow,
  LogicalPosition,
  LogicalSize,
} from "@tauri-apps/api/window";
import ReactDOM from "react-dom/client";
import App from "./app/App";
import { USE_CUSTOM_WINDOW_CONTROLS } from "./lib/platform";

if (USE_CUSTOM_WINDOW_CONTROLS) {
  document.documentElement.dataset.chrome = "borderless";
}

// Axiom dev branding + always-on-the-right positioning so the user can see
// the window even when Claude Code is running in the foreground.
async function positionAxiomRight() {
  const win = getCurrentWindow();
  try {
    await win.setTitle("Axiom (dev)");
    const mon = await currentMonitor();
    if (!mon) return;
    const scale = mon.scaleFactor || 1;
    const screenW = mon.size.width / scale;
    const screenH = mon.size.height / scale;
    const winW = Math.min(1200, Math.floor(screenW * 0.55));
    const winH = Math.min(1000, Math.floor(screenH - 80));
    const x = Math.floor(screenW - winW - 20);
    const y = 40;
    await win.setSize(new LogicalSize(winW, winH));
    await win.setPosition(new LogicalPosition(x, y));
  } catch (e) {
    console.warn("positionAxiomRight failed:", e);
  }
}
void positionAxiomRight();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <App />,
);

// Window starts hidden (per tauri.conf.json) so users never see a transparent
// shadow-only frame before React paints. Use setTimeout — rAF is throttled
// while the window is hidden and would never fire.
const showWindow = () => {
  getCurrentWindow()
    .show()
    .catch((e) => console.error("window.show failed:", e));
};
setTimeout(showWindow, 50);
// Safety net: if the first show somehow fails to take effect, force again.
setTimeout(showWindow, 500);
