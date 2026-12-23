"use client";
import { useEffect, useRef, type RefObject } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { SVGLoader } from "three/addons/loaders/SVGLoader.js";
import { ANT_PATH, LINK_PATH } from "@/lib/logo";
import { STAMP_EVENT } from "@/lib/stamp";

const FIELD = /* glsl */ `
  varying vec2 vUv; uniform float uTime, uRipple; uniform vec2 uRes, uPointer, uOrigin; uniform vec4 uCalm; uniform vec3 uBase, uDot, uLit;
  float wave(vec2 p) { return sin(p.x * 2.1 + uTime * .22) + sin(p.y * 2.7 - uTime * .17) + sin((p.x + p.y) * 1.6 + uTime * .13) + sin(length(p - vec2(.6, -.2)) * 4.2 - uTime * .3); }
  void main() {
    vec2 px = vUv * uRes; float cell = 16.0; vec2 id = floor(px / cell); vec2 local = fract(px / cell) - .5;
    vec2 p = (id * cell / uRes.y - vec2(.5 * uRes.x / uRes.y, .5)) * 2.0;
    float v = wave(p) * .11 + .46;
    float d = distance(id * cell, uPointer * uRes) / uRes.y;
    v += smoothstep(.34, .0, d) * .3;
    float ring = (1. - uRipple) * smoothstep(.16, .0, abs(distance(p, uOrigin) - uRipple * 2.6));
    // A calm oval behind the seal and the ticket under it, so the eye lands there. The ripple still crosses it.
    float calm = smoothstep(1., .4, length((p - uCalm.xy) / uCalm.zw)) * (1. - ring);
    float r = clamp(v + ring * .9, .06, .98) * .5 * (1. - calm * .85);
    float a = smoothstep(r, r - .1, length(local));
    gl_FragColor = vec4(mix(uBase, mix(uDot, uLit, smoothstep(.15, .6, ring)), a), 1.0);
  }`;

function shapesOf(path: string) {
  const { paths } = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${path}"/></svg>`);
  return paths.flatMap((p) => SVGLoader.createShapes(p));
}

function solid(shapes: THREE.Shape[], depth: number, bevel: number) {
  const geometry = new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 7, curveSegments: 20 });
  // One pass: center on the logo box, then scale and mirror Y (SVG y runs down). The normal matrix keeps normals outward.
  geometry.applyMatrix4(new THREE.Matrix4().makeScale(0.0034, -0.0034, 0.0034).multiply(new THREE.Matrix4().makeTranslation(-627, -653, 0)));
  // The mirror also flips winding, so each triangle is reversed to keep its front face outside.
  const a = geometry.getAttribute("position").array;
  for (let i = 0; i < a.length; i += 9) {
    for (let k = i; k < i + 3; k++) {
      const t = a[k]!;
      a[k] = a[k + 3]!;
      a[k + 3] = t;
    }
  }
  return geometry;
}

// The seal fills `anchor`, a box the page lays out, and its ripple starts where the anchor meets the belt.
export default function SealScene({ onReady, anchor }: { onReady: () => void; anchor: RefObject<HTMLElement | null> }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = host.current!;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 768 ? 1.5 : 1.75));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    element.append(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
    camera.position.z = 11;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const environment = pmrem.fromScene(room, 0.03).texture;
    scene.environment = environment;
    scene.environmentIntensity = 0.55;

    const key = new THREE.DirectionalLight("#fff3e2", 3.1);
    key.position.set(-4, 6, 8);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.radius = 7;
    Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
    scene.add(key);

    const uniforms = {
      uTime: { value: 8 }, uRipple: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) }, uPointer: { value: new THREE.Vector2(-1, -1) }, uOrigin: { value: new THREE.Vector2(0, 0) }, uCalm: { value: new THREE.Vector4(0, 0, 1, 1) },
      uBase: { value: new THREE.Color("#524ae9").convertLinearToSRGB() }, uDot: { value: new THREE.Color("#d66f47").convertLinearToSRGB() }, uLit: { value: new THREE.Color("#f5f28e").convertLinearToSRGB() },
    };
    const field = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, .999, 1.); }", fragmentShader: FIELD, depthWrite: false }));
    field.frustumCulled = false;
    field.renderOrder = -1;
    scene.add(field);

    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ color: "#140e5c", opacity: 0.42 }));
    shadow.position.z = -0.75;
    shadow.receiveShadow = true;
    scene.add(shadow);

    // Darker than the logo #d66f47 on purpose: the key light, room reflections and ACES tone mapping lift it to the logo orange on screen.
    const glaze = new THREE.MeshPhysicalMaterial({ color: "#9d401a", roughness: 0.34, clearcoat: 0.85, clearcoatRoughness: 0.16, sheen: 0.2 });
    const ink = new THREE.MeshPhysicalMaterial({ color: "#15110e", roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.1 });
    const seal = new THREE.Group();
    shapesOf(LINK_PATH).forEach((shape, i) => {
      const link = new THREE.Mesh(solid([shape], 74, 24), glaze);
      link.position.z = i ? 0.05 : -0.05;
      link.castShadow = link.receiveShadow = true;
      seal.add(link);
    });
    const ant = new THREE.Mesh(solid(shapesOf(ANT_PATH), 88, 9), ink);
    ant.castShadow = true;
    ant.position.z = 0.04;
    seal.add(ant);
    scene.add(seal);

    // Logo geometry is 975 x 640 SVG units at 0.0034 a unit; the slack leaves room for the tilt.
    const rest = { y: 0, dip: 0 };
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = element;
      renderer.setSize(w, h);
      uniforms.uRes.value.set(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const unit = (2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.z) / h; // world units per CSS pixel at z = 0
      const stage = element.getBoundingClientRect();
      const box = anchor.current?.getBoundingClientRect() ?? new DOMRect(stage.left + w * 0.2, stage.top + h * 0.2, w * 0.6, h * 0.4);
      // The seal tops out at 340px tall and sits right above the slot; any room left over stays open under the headline.
      const tall = Math.min(box.height, 340);
      const cx = box.left - stage.left + box.width / 2;
      const cy = box.bottom - stage.top - tall / 2;
      const scale = Math.min(box.width / (975 * 0.0034 * 1.12), tall / (640 * 0.0034 * 1.18)) * unit;
      seal.scale.setScalar(scale);
      seal.position.x = (cx - w / 2) * unit;
      rest.y = (h / 2 - cy) * unit;
      rest.dip = 640 * 0.0034 * scale * 0.16;
      seal.position.y = rest.y;
      // The shader works in units of half the stage height, with y up, centred on the stage.
      const slot = box.bottom - stage.top;
      uniforms.uOrigin.value.set(((cx - w / 2) / h) * 2, ((h / 2 - slot) / h) * 2);
      const sealWidth = (975 * 0.0034 * scale) / unit;
      uniforms.uCalm.value.set(uniforms.uOrigin.value.x, uniforms.uOrigin.value.y, (Math.max(sealWidth * 0.85, 220) / h) * 2, ((box.height * 0.6 + 200) / h) * 2);
      draw();
    };

    const target = { x: -0.18, y: 0.32 };
    let press = 0;
    let frame = 0;
    let last = 0;
    const draw = () => renderer.render(scene, camera);
    const tick = (now: number) => {
      const delta = Math.min((now - last) / 1000, 0.05);
      last = now;
      uniforms.uTime.value += delta;
      uniforms.uRipple.value = Math.min(1, uniforms.uRipple.value + delta * 0.95);
      press = Math.max(0, press - delta * 1.9);
      const push = Math.sin(Math.min(1, press) * Math.PI);
      seal.rotation.x += (target.x - seal.rotation.x) * Math.min(1, delta * 5);
      seal.rotation.y += (target.y + Math.sin(uniforms.uTime.value * 0.4) * 0.05 - seal.rotation.y) * Math.min(1, delta * 5);
      seal.position.z = -push * 0.62;
      seal.position.y = rest.y - push * rest.dip;
      ant.rotation.z += delta * (0.12 + push * 5);
      draw();
      frame = requestAnimationFrame(tick);
    };
    const start = () => {
      if (still || frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };

    const move = (event: PointerEvent) => {
      const box = element.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width;
      const y = (event.clientY - box.top) / box.height;
      uniforms.uPointer.value.set(x, 1 - y);
      target.y = THREE.MathUtils.clamp((x - 0.5) * 1.1, -0.6, 0.6);
      target.x = THREE.MathUtils.clamp((y - 0.5) * 0.8, -0.45, 0.45);
    };
    const stamp = () => {
      press = 1;
      uniforms.uRipple.value = 0;
    };
    const seen = new IntersectionObserver(([entry]) => (entry!.isIntersecting && !document.hidden ? start() : stop()));
    const visibility = () => (document.hidden ? stop() : start());
    const sized = new ResizeObserver(resize);
    let live = true;
    // Shaders compile in parallel where the driver allows, so the page stays responsive while the seal loads.
    renderer.compileAsync(scene, camera).catch(() => undefined).then(() => {
      if (!live) return;
      seen.observe(element);
      sized.observe(element);
      if (anchor.current) sized.observe(anchor.current);
      addEventListener("pointermove", move, { passive: true });
      addEventListener(STAMP_EVENT, stamp);
      element.addEventListener("click", stamp);
      document.addEventListener("visibilitychange", visibility);
      resize();
      onReady();
    });

    return () => {
      live = false;
      stop();
      seen.disconnect();
      sized.disconnect();
      removeEventListener("pointermove", move);
      removeEventListener(STAMP_EVENT, stamp);
      document.removeEventListener("visibilitychange", visibility);
      scene.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        node.geometry.dispose();
        (node.material as THREE.Material).dispose();
      });
      environment.dispose();
      room.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [onReady, anchor]);

  return <div ref={host} className="absolute inset-0 [&>canvas]:block" />;
}
