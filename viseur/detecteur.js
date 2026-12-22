// Détection des personnes, dans un fil séparé pour ne pas ralentir le jeu.
import { ObjectDetector, FilesetResolver } from './lib/vision_bundle.mjs';
const url = p => new URL(p, self.location.href).href;
let det;
(async () => {
  const files = await FilesetResolver.forVisionTasks(url('./lib/wasm'), true);
  det = await ObjectDetector.createFromOptions(files, {
    baseOptions: { modelAssetPath: url('./lib/personne.tflite'), delegate: 'CPU' },
    runningMode: 'IMAGE', scoreThreshold: .35, maxResults: 6, categoryAllowlist: ['person'],
  });
  postMessage({ ready: 1 });
})().catch(e => postMessage({ error: String(e?.message || e) }));
onmessage = ({ data }) => {
  if (!det) return;
  const t = performance.now(), n = data.img.width;
  try {
    const r = det.detect(data.img).detections.map(d => ({
      x: d.boundingBox.originX / n, y: d.boundingBox.originY / n,
      w: d.boundingBox.width / n, h: d.boundingBox.height / n, s: d.categories[0].score }));
    postMessage({ boxes: r, ms: performance.now() - t, crop: data.crop });
  } catch (e) { postMessage({ boxes: [], ms: 0, crop: data.crop, error: String(e.message) }); }
};
