import {
  Box3,
  DirectionalLight,
  Group,
  Mesh,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  Sphere,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { Model, UpAxis } from "./model.ts";

export type Direction = "angle" | "front" | "right" | "top";

const FIELD_OF_VIEW = 35;
const MARGIN = 1.1;
const DIRECTIONS: Record<Direction, Vector3> = {
  angle: new Vector3(1, 0.8, 1.4).normalize(),
  front: new Vector3(0, 0, 1),
  right: new Vector3(1, 0, 0),
  top: new Vector3(0, 1, 0),
};
const TURN: Record<UpAxis, number> = { y: 0, z: -Math.PI / 2 };

export class Viewport {
  readonly #renderer: WebGLRenderer;
  readonly #scene = new Scene();
  readonly #camera = new PerspectiveCamera(FIELD_OF_VIEW);
  readonly #controls: OrbitControls;
  readonly #turned = new Group();
  readonly #resizing: ResizeObserver;
  readonly #container: HTMLElement;
  #radius = 1;
  #frame = 0;

  constructor(container: HTMLElement, model: Model) {
    this.#container = container;
    this.#renderer = new WebGLRenderer({ antialias: true, alpha: true });
    this.#renderer.setPixelRatio(window.devicePixelRatio);
    container.append(this.#renderer.domElement);
    this.#controls = new OrbitControls(this.#camera, this.#renderer.domElement);
    this.#controls.addEventListener("change", () => this.#drawSoon());
    this.#turned.add(model.object);
    this.#scene.add(this.#turned, this.#camera);
    this.#light();
    this.#resizing = new ResizeObserver(() => this.#resize());
    this.#resizing.observe(container);
    this.#resize();
    this.setUp(model.up);
    this.look("angle");
  }

  setUp(up: UpAxis): void {
    this.#turned.position.set(0, 0, 0);
    this.#turned.rotation.x = TURN[up];
    this.#turned.updateMatrixWorld(true);
    const { center, radius } = new Box3().setFromObject(this.#turned, true).getBoundingSphere(new Sphere());
    this.#turned.position.copy(center).negate();
    this.#radius = Math.max(radius, Number.EPSILON);
    this.#drawSoon();
  }

  look(direction: Direction): void {
    this.#place(DIRECTIONS[direction]);
  }

  fit(): void {
    this.#place(this.#camera.position.clone().sub(this.#controls.target).normalize());
  }

  setWireframe(isWireframe: boolean): void {
    this.#turned.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      for (const material of [part.material].flat()) material.wireframe = isWireframe;
    });
    this.#drawSoon();
  }

  close(): void {
    cancelAnimationFrame(this.#frame);
    this.#resizing.disconnect();
    this.#controls.dispose();
    this.#renderer.dispose();
    this.#renderer.forceContextLoss();
    this.#renderer.domElement.remove();
  }

  #light(): void {
    const generator = new PMREMGenerator(this.#renderer);
    this.#scene.environment = generator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.#scene.environmentIntensity = 0.45;
    generator.dispose();
    const lamp = new DirectionalLight("white", 1.2);
    lamp.position.set(-1, 2, 1);
    this.#camera.add(lamp);
  }

  #place(direction: Vector3): void {
    const narrowest = Math.min(1, this.#camera.aspect);
    const halfAngle = Math.atan(Math.tan((FIELD_OF_VIEW * Math.PI) / 360) * narrowest);
    const distance = (this.#radius * MARGIN) / Math.sin(halfAngle);
    this.#camera.near = this.#radius / 100;
    this.#camera.far = this.#radius * 200;
    this.#camera.updateProjectionMatrix();
    this.#controls.minDistance = this.#radius / 20;
    this.#controls.maxDistance = this.#radius * 100;
    this.#controls.target.set(0, 0, 0);
    this.#camera.position.copy(direction).multiplyScalar(distance);
    this.#controls.update();
    this.#drawSoon();
  }

  #resize(): void {
    const { clientWidth, clientHeight } = this.#container;
    if (clientWidth === 0 || clientHeight === 0) return;
    this.#camera.aspect = clientWidth / clientHeight;
    this.#camera.updateProjectionMatrix();
    this.#renderer.setSize(clientWidth, clientHeight);
    this.#drawSoon();
  }

  #drawSoon(): void {
    cancelAnimationFrame(this.#frame);
    this.#frame = requestAnimationFrame(() => this.#renderer.render(this.#scene, this.#camera));
  }
}
