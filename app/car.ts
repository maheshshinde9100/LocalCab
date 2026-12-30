import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
export function taxi(el: HTMLElement) {
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-3.1, 3.1, 3.1, -3.1, 0.1, 100);
  camera.position.set(4, 7, 5);
  camera.lookAt(0, 0, 0);
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(96, 96);
  renderer.setPixelRatio(2);
  el.replaceChildren(renderer.domElement);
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
  }
  const gold = 0xffaf00,
    black = 0x151d24;
  part(0, 0.55, 0, 2, 0.85, 4.25, gold, 0.26);
  part(0, 1.1, -0.18, 1.84, 0.95, 2.63, black, 0.37);
  part(0, 1.53, -0.22, 1.64, 0.19, 2, gold, 0.12);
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
  scene.add(new T.HemisphereLight(0xffffff, 0xd1d1d1, 2));
  const light = new T.DirectionalLight(0xfff4d8, 3);
  light.position.set(3, 8, -4);
  scene.add(light);
  car.rotation.y = -1.48;
  renderer.render(scene, camera);
  return () => {
    car.children.forEach((o) => {
      const m = o as T.Mesh;
      m.geometry.dispose();
      (m.material as T.Material).dispose();
    });
    renderer.dispose();
  };
}
