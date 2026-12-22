# Three.js scene module

`threeScene.js` owns the 3D scene, materials, camera, walk mode and 2D/3D sync. It imports live project data from `editor/planEditor.js` and registers scene controls through `services/sceneController.js`; it no longer depends on global script load order.

The 3D container and walk hints live in Vue files `views/Scene3DView.js` / `Scene3DView.html`.
