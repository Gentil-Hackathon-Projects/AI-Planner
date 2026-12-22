// Shared by the editor and the lazily loaded Three.js scene so nothing is hung on window.
export let sceneController = null;
export function registerScene(controller) {
  sceneController = controller;
}
