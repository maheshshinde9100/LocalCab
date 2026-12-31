import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
const sprites = new Map<string, string>();
function display(el: HTMLElement, src: string) {
  const sprite = new Image();
  sprite.src = src;
  sprite.alt = "";
  el.replaceChildren(sprite);
  return () => sprite.remove();
}
export function vehicleModel(el: HTMLElement, vehicle: string) {
  const cached = sprites.get(vehicle);
  if (cached) return display(el, cached);
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-3.1, 3.1, 3.1, -3.1, 0.1, 100);
  camera.position.set(4, 7, 5);
  camera.lookAt(0, 0, 0);
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(96, 96);
  renderer.setPixelRatio(2);

  const car = new T.Group();
  scene.add(car);
  function part(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    l: number,
    color: number,
    r = 0.05,
  ) {
    const mesh = new T.Mesh(
      new RoundedBoxGeometry(w, h, l, 3, r),
      new T.MeshStandardMaterial({ color, roughness: 0.45 }),
    );
    mesh.position.set(x, y, z);
    car.add(mesh);
    return mesh;
  }
  const gold = 0xffaf00,
    black = 0x151d24;
  const paint = vehicle === "NON_AC" ? 0xa4b3b8 : gold;
  if (vehicle === "AUTO") {
    part(0, 0.8, 0, 2, 0.9, 3.6, 0x158053, 0.22);
    part(0, 1.68, -0.05, 1.98, 1.05, 3.25, black, 0.25);
    part(0, 2.29, -0.05, 2.1, 0.36, 3.5, gold, 0.18);
    part(0, 1.25, 1.71, 1.9, 0.35, 0.26, gold);
    part(0, 1.78, 1.56, 1.62, 0.7, 0.12, 0x92c6cf);
    part(0, 0.92, 1.82, 0.52, 0.36, 0.08, 0xffffd9);
    part(0, 0.42, 1.56, 0.46, 0.84, 0.88, black, 0.21);
    for (const s of [-1, 1]) {
      part(s, 1.67, 0.2, 0.09, 0.78, 0.12, gold);
      part(s, 0.4, -1.08, 0.32, 0.83, 0.92, black, 0.15);
      part(s * 1.16, 0.4, -1.08, 0.04, 0.4, 0.43, 0xe0e3df);
    }
  } else if (vehicle === "BIKE") {
    for (const z of [-1.37, 1.37]) {
      for (const [radius, color, width] of [
        [0.7, black, 0.38],
        [0.44, 0xb4c1c2, 0.4],
        [0.18, black, 0.44],
      ]) {
        const mesh = new T.Mesh(
          new T.CylinderGeometry(radius, radius, width, 28),
          new T.MeshStandardMaterial({ color }),
        );
        mesh.rotation.z = Math.PI / 2;
        mesh.position.set(0, 0.7, z);
        car.add(mesh);
      }
      part(0, 1.12, z * 0.84, 0.18, 1.4, 0.19, 0x91a5ac).rotation.x =
        z > 0 ? -0.38 : 0.6;
    }
    part(0, 0.92, 0, 0.86, 0.83, 1.42, black, 0.22);
    part(0, 1.45, 0.3, 1, 0.83, 1.42, 0xe94119, 0.36);
    part(0, 1.5, -0.96, 0.86, 0.3, 1.6, black, 0.14);
    part(0, 1.81, 1.07, 0.7, 0.56, 0.5, 0xffe2a7, 0.2);
    part(0, 2.04, 0.87, 1.86, 0.18, 0.18, black);
    part(0, 1.32, -1.67, 0.69, 0.36, 0.29, 0xf13516);
    part(0.56, 0.69, -0.85, 0.25, 0.26, 1.75, 0xb3bec3);
  } else {
    part(0, 0.55, 0, 2, 0.85, 4.25, paint, 0.26);
    part(0, 1.1, -0.18, 1.84, 0.95, 2.63, black, 0.37);
    part(0, 1.53, -0.22, 1.64, 0.19, 2, paint, 0.12);
    part(0, 1.74, 0, 0.89, 0.27, 0.32, 0xffedbc);
    part(0, 0.5, 2.12, 1, 0.33, 0.05, black);
    for (const s of [-1, 1]) {
      part(s * 0.68, 0.68, 2.08, 0.45, 0.23, 0.1, 0xfff9e2);
      part(s * 0.7, 0.62, -2.09, 0.4, 0.24, 0.09, 0xb61406);
      part(s * 1.06, 1, 0.8, 0.32, 0.2, 0.26, gold);
      part(s * 0.917, 1.08, -0.22, 0.06, 0.74, 0.13, gold);
      for (const z of [-1.33, 1.33]) {
        for (const [r, c] of [
          [0.41, black],
          [0.23, 0xadb2b3],
        ]) {
          const wheel = new T.Mesh(
            new T.CylinderGeometry(r, r, r === 0.41 ? 0.25 : 0.27, 24),
            new T.MeshStandardMaterial({ color: c }),
          );
          wheel.rotation.z = Math.PI / 2;
          wheel.position.set(s * 0.92, 0.35, z);
          car.add(wheel);
        }
      }
    }
  }
  scene.add(new T.HemisphereLight(0xffffff, 0xd1d1d1, 2));
  const light = new T.DirectionalLight(0xfff4d8, 3);
  light.position.set(3, 8, -4);
  scene.add(light);
  car.rotation.y = -0.48;
  car.position.y = -0.75;
  renderer.render(scene, camera);
  // Keep React in charge of the fallback image. The model is a static sprite.
  const src = renderer.domElement.toDataURL();
  sprites.set(vehicle, src);

  car.children.forEach((o) => {
    const m = o as T.Mesh;
    m.geometry.dispose();
    (m.material as T.Material).dispose();
  });
  renderer.dispose();
  renderer.forceContextLoss();
  return display(el, src);
}
