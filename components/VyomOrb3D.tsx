"use client";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { prefersReducedMotion } from "@/lib/motion";
import type { CoreState } from "@/lib/types";

export type { CoreState };

type VyomOrb3DProps = {
  state?: CoreState;
  audioLevel?: number;
  size?: "sm" | "md" | "lg";
  interactive?: boolean;
  lowPower?: boolean;
  onPulseClick?: () => void;
  className?: string;
};

const ORB_MOOD: Record<
  CoreState,
  { color: number; emissive: number; ringColor: number; speed: number; wave: number }
> = {
  idle: {
    color: 0x181b22,
    emissive: 0x090b0e,
    ringColor: 0x8b909a,
    speed: 0.42,
    wave: 0.032,
  },
  standby: {
    color: 0x181b22,
    emissive: 0x090b0e,
    ringColor: 0x8b909a,
    speed: 0.42,
    wave: 0.032,
  },
  wake: {
    color: 0x21262e,
    emissive: 0x10141b,
    ringColor: 0xc4c8d0,
    speed: 0.85,
    wave: 0.045,
  },
  listening: {
    color: 0x262b35,
    emissive: 0x0d1b18,
    ringColor: 0x34d399,
    speed: 1.05,
    wave: 0.055,
  },
  thinking: {
    color: 0x20242c,
    emissive: 0x12151c,
    ringColor: 0xf5f5f7,
    speed: 1.7,
    wave: 0.072,
  },
  speaking: {
    color: 0x2b303a,
    emissive: 0x141820,
    ringColor: 0xf5f5f7,
    speed: 1.15,
    wave: 0.06,
  },
  error: {
    color: 0x1f1417,
    emissive: 0x1c0b0e,
    ringColor: 0xf87171,
    speed: 0.25,
    wave: 0.015,
  },
};

function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture | null {
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x060709);

    // Architectural studio softbox reflection planes for realistic dark chrome speculars
    const softboxMatTop = new THREE.MeshBasicMaterial({ color: 0xf5f5f7 });
    const softboxTop = new THREE.Mesh(new THREE.PlaneGeometry(14, 5), softboxMatTop);
    softboxTop.position.set(0, 7, 2);
    softboxTop.lookAt(0, 0, 0);
    envScene.add(softboxTop);

    const softboxMatSide = new THREE.MeshBasicMaterial({ color: 0xc4c8d0 });
    const softboxLeft = new THREE.Mesh(new THREE.PlaneGeometry(8, 12), softboxMatSide);
    softboxLeft.position.set(-7.5, 1.5, 3);
    softboxLeft.lookAt(0, 0, 0);
    envScene.add(softboxLeft);

    const softboxRight = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 10),
      new THREE.MeshBasicMaterial({ color: 0x9aa0ab })
    );
    softboxRight.position.set(7, -1.5, -2.5);
    softboxRight.lookAt(0, 0, 0);
    envScene.add(softboxRight);

    const stripBottom = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 2.5),
      new THREE.MeshBasicMaterial({ color: 0x4b515c })
    );
    stripBottom.position.set(0, -6.5, 3.5);
    stripBottom.lookAt(0, 0, 0);
    envScene.add(stripBottom);

    const rt = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    return rt.texture;
  } catch {
    return null;
  }
}

export function VyomOrb3D({
  state = "idle",
  audioLevel = 0,
  size = "md",
  interactive = true,
  lowPower = false,
  onPulseClick,
  className = "",
}: VyomOrb3DProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef<CoreState>(state);
  const audioRef = useRef<number>(audioLevel);
  const [fallbackActive, setFallbackActive] = useState(lowPower);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    audioRef.current = audioLevel;
  }, [audioLevel]);

  useEffect(() => {
    if (lowPower || prefersReducedMotion(false)) {
      setFallbackActive(true);
      return;
    }
    const container = hostRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "default",
      });
    } catch {
      setFallbackActive(true);
      return;
    }

    setFallbackActive(false);
    const width = Math.max(container.clientWidth, 40);
    const height = Math.max(container.clientHeight, 40);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const envTex = createStudioEnvironment(renderer);
    if (envTex) scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 100);
    camera.position.z = size === "sm" ? 4.1 : 4.45;

    // Restrained neutral pearl/chrome directional studio lights
    scene.add(new THREE.AmbientLight(0xd4d8e0, 0.6));

    const keyLight = new THREE.DirectionalLight(0xf5f5f7, 3.6);
    keyLight.position.set(3.2, 4.0, 3.8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xc4c8d0, 2.2);
    rimLight.position.set(-4.0, -2.2, -1.8);
    scene.add(rimLight);

    const root = new THREE.Group();
    scene.add(root);

    // 1. Sculpted Liquid-Chrome Dark Titanium Sphere
    const detail = size === "sm" ? 3 : 4;
    const geo = new THREE.IcosahedronGeometry(0.95, detail);
    const baseAttr = geo.getAttribute("position") as THREE.BufferAttribute;
    const basePos = new Float32Array(baseAttr.array);

    const orbMat = new THREE.MeshPhysicalMaterial({
      color: ORB_MOOD[stateRef.current].color,
      emissive: ORB_MOOD[stateRef.current].emissive,
      emissiveIntensity: 0.45,
      metalness: 0.94,
      roughness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.65,
    });
    const orbMesh = new THREE.Mesh(geo, orbMat);
    root.add(orbMesh);

    // 2. Precision Titanium Hairline Equator Ring
    const ringGeo = new THREE.TorusGeometry(1.38, 0.0085, 16, 128);
    const ringMat = new THREE.MeshBasicMaterial({
      color: ORB_MOOD[stateRef.current].ringColor,
      transparent: true,
      opacity: 0.58,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.set(Math.PI / 2.6, -0.3, 0.18);
    root.add(ringMesh);

    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let velX = 0;
    let velY = 0;
    let dragX = 0;
    let dragY = 0;

    const onDown = (e: PointerEvent) => {
      if (!interactive) return;
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging || !interactive) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      velY = dx * 0.01;
      velX = dy * 0.01;
      dragY += velY;
      dragX += velX;
    };
    const onUp = () => {
      dragging = false;
    };

    const dom = renderer.domElement;
    dom.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);

    const resize = () => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 40);
      const h = Math.max(container.clientHeight, 40);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const clock = new THREE.Clock();
    const targetColor = new THREE.Color();
    const targetEmissive = new THREE.Color();
    const targetRing = new THREE.Color();
    let animTime = 0;
    let raf = 0;

    const renderFrame = () => {
      raf = requestAnimationFrame(renderFrame);
      const dt = Math.min(clock.getDelta(), 0.05);
      const curState = stateRef.current;
      const mood = ORB_MOOD[curState] ?? ORB_MOOD.idle;
      // Only listening & speaking react to genuine audio input/playback amplitude
      const activeAudio =
        curState === "listening" || curState === "speaking" ? Math.max(0, audioRef.current) : 0;

      animTime += dt * (mood.speed + activeAudio * 1.4);

      targetColor.setHex(mood.color);
      targetEmissive.setHex(mood.emissive);
      targetRing.setHex(mood.ringColor);

      orbMat.color.lerp(targetColor, 0.08);
      orbMat.emissive.lerp(targetEmissive, 0.08);
      ringMat.color.lerp(targetRing, 0.1);
      ringMat.opacity =
        curState === "error"
          ? 0.72
          : curState === "listening" || curState === "speaking"
          ? 0.45 + Math.min(0.45, activeAudio * 0.65)
          : 0.42;

      // Flowing sculpted helical wave surface (matches dark chrome ribbon sculpture)
      const pos = geo.getAttribute("position") as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      const amp = mood.wave + activeAudio * 0.13;

      for (let i = 0; i < arr.length; i += 3) {
        const bx = basePos[i];
        const by = basePos[i + 1];
        const bz = basePos[i + 2];
        const len = Math.sqrt(bx * bx + by * by + bz * bz) || 1;
        const nx = bx / len;
        const ny = by / len;
        const nz = bz / len;

        // Diagonal spiral chrome ribs + gentle fluid undulation
        const ribbon = Math.sin((ny * 5.2 + nx * 3.4 - nz * 2.1) + animTime * 0.9);
        const swell = Math.cos(nx * 3.1 - animTime * 0.6) * Math.sin(nz * 2.8 + animTime * 0.7);
        const disp = 1 + ribbon * amp + swell * (amp * 0.45);

        arr[i] = bx * disp;
        arr[i + 1] = by * disp;
        arr[i + 2] = bz * disp;
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();

      if (!dragging) {
        dragY += velY;
        dragX += velX;
        velX *= 0.92;
        velY *= 0.92;
      }

      root.rotation.y = dragY + animTime * 0.24;
      root.rotation.x = dragX + Math.sin(animTime * 0.32) * 0.08;

      const scaleTarget = 1 + activeAudio * 0.14 + (curState === "thinking" ? 0.03 : 0);
      root.scale.lerp(new THREE.Vector3(scaleTarget, scaleTarget, scaleTarget), 0.14);

      ringMesh.rotation.z = 0.18 + animTime * 0.16;

      renderer.render(scene, camera);
    };
    renderFrame();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      dom.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      geo.dispose();
      orbMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      envTex?.dispose();
      renderer.dispose();
    };
  }, [interactive, lowPower, size]);

  if (fallbackActive) {
    const scale =
      state === "listening" || state === "speaking" ? 1 + Math.min(0.14, audioLevel * 0.18) : 1;
    return (
      <div
        className={`vyom-orb vyom-orb-fallback size-${size} state-${state} ${className}`}
        style={{ transform: `scale(${scale.toFixed(3)})` }}
        onClick={onPulseClick}
        role={onPulseClick ? "button" : "img"}
        aria-label={`VYOM Orb (${state})`}
        tabIndex={onPulseClick ? 0 : undefined}
      >
        <div className="orb-svg-core">
          <div className="orb-chrome-sheen" />
          <div className="orb-ring-css" />
        </div>
      </div>
    );
  }

  return (
    <div
      ref={hostRef}
      className={`vyom-orb size-${size} state-${state} ${className}`}
      onClick={onPulseClick}
      role={onPulseClick ? "button" : "img"}
      tabIndex={onPulseClick ? 0 : undefined}
      title={onPulseClick ? "Toggle VYOM Voice" : "VYOM Intelligence Orb"}
      onKeyDown={(e) => {
        if (onPulseClick && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onPulseClick();
        }
      }}
    />
  );
}
