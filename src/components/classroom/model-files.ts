import { LoadingManager } from "three";

// The classroom's models that come as several files (a .gltf beside its .bin
// and textures, which it names relative to itself): Vite gives each file its
// own URL, so the loader is pointed at them by name. One map for every model
// (their names don't collide), and one manager, since React Three Fiber keeps
// one loader per class, shared between the props and the students.

const FILES: Record<string, string> = {};

export const manager = new LoadingManager();
manager.setURLModifier((url) => {
  const name = Object.keys(FILES).find((file) => url.endsWith(file));
  return name ? FILES[name] : url;
});

export function addModelFiles(files: Record<string, string>) {
  Object.assign(FILES, files);
}
