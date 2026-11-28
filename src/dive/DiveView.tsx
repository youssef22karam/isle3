import { Canvas, extend, useFrame, useThree } from "@react-three/fiber";
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three/webgpu";
import { orbitPoint } from "../kelp/engine/controls";
import { Post } from "../kelp/engine/Post";
import { quality, type Tier } from "../kelp/engine/quality";
import { settings } from "../kelp/engine/settings";
import { sound } from "../kelp/engine/sound";
import { Scene } from "../kelp/index";
import { floorAssets } from "../kelp/procedural";
import { EYE, EYE_YAW, depthAt, floorAt, setSite, site, swimInput, swimmer, toWorld, type Site, type WaterKind } from "../kelp/site";
import { CURRENT } from "../kelp/versions";
import { holding } from "../kelp/voices";
import { SURFACE, motion } from "../kelp/water";

// R3F's elements built from the WebGPU build of three.
extend(THREE as unknown as Parameters<typeof extend>[0]);

const clamp = THREE.MathUtils.clamp;
const KIND_LABEL: Record<WaterKind, string> = { sea: "Sea", lake: "Lake", river: "River", swamp: "Wetland" };
const KIND_DOT: Record<WaterKind, string> = { sea: "#3fa3c4", lake: "#4fb59e", river: "#93a45c", swamp: "#a8833e" };
const KIND_BACK: Record<WaterKind, string> = { sea: "#04202a", lake: "#06241f", river: "#15190a", swamp: "#140f06" };

// How far from the middle of the forest the swimmer may go before the water further on is grown round them.
const REACH = 12.2;
const keys = { x: 0, y: 0, rise: 0, fast: false };

function Swim({ onEdge }: { onEdge: () => void }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const dom = useThree((s) => s.gl.domElement) as HTMLCanvasElement;
  const ahead = useMemo(() => new THREE.Vector3(), []);
  const velocity = useMemo(() => new THREE.Vector3(), []);
  const edge = useRef(onEdge);
  edge.current = onEdge;
  const told = useRef(false);

  useEffect(() => {
    orbitPoint.current = ahead;
    return () => {
      orbitPoint.current = null;
    };
  }, [ahead]);

  // Dragging turns the head, on a screen or with a mouse; holding a weed (voices.holding) pulls it instead.
  useEffect(() => {
    const pointers = new Map<number, { x: number; y: number }>();
    const down = (e: PointerEvent) => pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const move = (e: PointerEvent) => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (holding.on) return;
      swimmer.yaw -= dx * 0.0042;
      swimmer.pitch = clamp(swimmer.pitch - dy * 0.0042, -1.4, 1.4);
    };
    const up = (e: PointerEvent) => pointers.delete(e.pointerId);
    dom.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      dom.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [dom]);

  useFrame((_, raw) => {
    const dt = Math.min(raw, 1 / 20);
    const cp = Math.cos(swimmer.pitch);
    const fx = -Math.sin(swimmer.yaw) * cp;
    const fy = Math.sin(swimmer.pitch);
    const fz = -Math.cos(swimmer.yaw) * cp;
    const rx = Math.cos(swimmer.yaw);
    const rz = -Math.sin(swimmer.yaw);
    const ix = clamp(swimInput.x + keys.x, -1, 1);
    const iy = clamp(swimInput.y + keys.y, -1, 1);
    const ir = clamp(swimInput.rise + keys.rise, -1, 1);
    const speed = swimInput.fast || keys.fast ? 3.6 : 2.1;
    const k = 1 - Math.exp(-dt * 3);
    velocity.x += ((fx * iy + rx * ix) * speed - velocity.x) * k;
    velocity.y += ((fy * iy + ir * 0.85) * speed - velocity.y) * k;
    velocity.z += ((fz * iy + rz * ix) * speed - velocity.z) * k;
    // The current carries a swimmer who is not holding against it.
    const carry = 0.55;
    let nx = swimmer.x + (velocity.x + motion.flowX * carry) * dt;
    let nz = swimmer.z + (velocity.z + motion.flowZ * carry) * dt;
    // The banks: no swimming where the water is too thin to float in; slide along them instead.
    if (depthAt(nx, nz) < 0.5 && depthAt(nx, nz) < depthAt(swimmer.x, swimmer.z)) {
      if (depthAt(nx, swimmer.z) >= 0.5) nz = swimmer.z;
      else if (depthAt(swimmer.x, nz) >= 0.5) nx = swimmer.x;
      else {
        nx = swimmer.x;
        nz = swimmer.z;
      }
      velocity.multiplyScalar(0.6);
    }
    swimmer.x = nx;
    swimmer.z = nz;
    const low = floorAt(nx, nz) + 0.3;
    // Kept under the surface's swell where the water is deep enough to be.
    const top = SURFACE - 0.2 - Math.min(0.3, motion.swell * 0.6);
    swimmer.y = clamp(swimmer.y + velocity.y * dt, Math.min(low, top), top);
    // A slow breath of movement even at rest.
    const breath = Math.sin(performance.now() * 0.0011) * 0.012;
    camera.position.set(swimmer.x, swimmer.y + breath, swimmer.z);
    camera.rotation.order = "YXZ";
    camera.rotation.set(swimmer.pitch, swimmer.yaw, 0);
    ahead.set(swimmer.x + fx * 2.6, swimmer.y + fy * 2.6, swimmer.z + fz * 2.6);
    swimmer.depth = SURFACE - swimmer.y;
    swimmer.water = depthAt(nx, nz);
    swimmer.speed = velocity.length();
    if (!told.current && Math.hypot(nx - 0.6, nz - 1.5) > REACH) {
      told.current = true;
      edge.current();
    }
  }, -2);
  return null;
}

class Guard extends Component<{ children: ReactNode; onError?: () => void }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(error: Error) {
    return { error: error.message || String(error) };
  }
  componentDidCatch() {
    this.props.onError?.();
  }
  render() {
    if (this.state.error)
      return (
        <div className="absolute inset-0 flex items-center justify-center p-8 text-center text-teal-50/80">
          <div>
            <p className="mb-2 text-lg">The water could not be drawn on this device.</p>
            <p className="text-sm opacity-60">{this.state.error}</p>
          </div>
        </div>
      );
    return this.props.children;
  }
}

// The stick to swim by: forward and back along the way the eye looks, and sideways.
function Stick() {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const base = useRef<HTMLDivElement>(null);
  const id = useRef<number | null>(null);
  const at = (e: React.PointerEvent) => {
    const r = base.current!.getBoundingClientRect();
    let x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    let y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const m = Math.hypot(x, y);
    if (m > 1) {
      x /= m;
      y /= m;
    }
    swimInput.x = x;
    swimInput.y = -y;
    swimInput.fast = m > 0.92;
    setKnob({ x, y });
  };
  const end = () => {
    id.current = null;
    swimInput.x = 0;
    swimInput.y = 0;
    swimInput.fast = false;
    setKnob({ x: 0, y: 0 });
  };
  useEffect(() => end, []);
  return (
    <div
      ref={base}
      className="pointer-events-auto absolute bottom-5 left-5 h-28 w-28 touch-none rounded-full border border-white/20 bg-black/25 backdrop-blur-sm"
      onPointerDown={(e) => {
        id.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        at(e);
      }}
      onPointerMove={(e) => id.current === e.pointerId && at(e)}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div className="absolute left-1/2 top-1/2 h-12 w-12 rounded-full border border-white/40 bg-white/20" style={{ transform: `translate(calc(-50% + ${knob.x * 32}px), calc(-50% + ${knob.y * 32}px))` }} />
    </div>
  );
}

function Hold({ dir, label, children }: { dir: number; label: string; children: ReactNode }) {
  const set = (v: number) => () => {
    swimInput.rise = v;
  };
  useEffect(() => set(0), []);
  return (
    <button
      aria-label={label}
      title={label}
      className="pointer-events-auto flex h-12 w-12 touch-none select-none items-center justify-center rounded-full border border-white/20 bg-black/25 text-white/85 backdrop-blur-sm active:bg-white/25"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        set(dir)();
      }}
      onPointerUp={set(0)}
      onPointerCancel={set(0)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

function Readout({ kind, name }: { kind: WaterKind; name: string }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => tick((n) => n + 1), 250);
    return () => window.clearInterval(t);
  }, []);
  return (
    <div className="pointer-events-none absolute left-3 top-3 max-w-[60vw] rounded-2xl border border-white/10 bg-black/30 px-3 py-2 text-white/90 backdrop-blur-md">
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: KIND_DOT[kind] }} />
        <span className="truncate text-[13px] font-semibold tracking-wide">{name || KIND_LABEL[kind]}</span>
      </div>
      <div className="mt-0.5 font-mono text-[10.5px] tabular-nums text-white/60">
        {KIND_LABEL[kind].toUpperCase()} · {Math.max(0, swimmer.depth).toFixed(1)} m down · bed {swimmer.water.toFixed(1)} m
      </div>
    </div>
  );
}

export type DiveStart = { site: Omit<Site, "phi">; yaw: number };

export function DiveView({ start, resite, onSurface }: { start: DiveStart; resite: (vx: number, vz: number) => Omit<Site, "phi"> | null; onSurface: (vx: number, vz: number, yaw: number) => void }) {
  const [ready, setReady] = useState(false);
  const [shown, setShown] = useState(false);
  const [veil, setVeil] = useState(false);
  const [stretch, setStretch] = useState(0);
  const [muted, setMuted] = useState(sound.muted);
  const [hint, setHint] = useState(true);
  const coarse = useMemo(() => window.matchMedia("(pointer: coarse)").matches || Math.min(window.innerWidth, window.innerHeight) < 600, []);

  // Before anything is grown: the site, the swimmer at the eye's start looking the way they were on the island, the
  // water's own current, and how finely this device can draw it.
  const begun = useRef(false);
  if (!begun.current) {
    begun.current = true;
    setSite({ ...start.site, phi: start.yaw - EYE_YAW });
    const floor = floorAt(EYE[0], EYE[1]);
    const depth = SURFACE - floor;
    Object.assign(swimmer, { x: EYE[0], z: EYE[1], y: floor + clamp(depth * 0.45, 0.3, 1.3), yaw: EYE_YAW, pitch: 0.14 });
    Object.assign(swimInput, { x: 0, y: 0, rise: 0, fast: false });
    settings.set("current", CURRENT[site.current.kind === "sea" ? "forest" : site.current.kind]);
    const asked: Tier = start.site.quality === "high" ? "high" : start.site.quality === "light" ? "low" : "medium";
    quality.set(coarse && asked !== "low" ? (asked === "high" ? "medium" : "low") : asked);
  }
  const tier = quality.get();
  const kind = site.current.kind;

  useEffect(() => {
    const t = window.setTimeout(() => {
      floorAssets(tier !== "low");
      setReady(true);
    }, 40);
    const h = window.setTimeout(() => setHint(false), 9000);
    return () => {
      window.clearTimeout(t);
      window.clearTimeout(h);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keys: WASD or the arrows to swim, Space / E up, Shift / Q / C down, R to come up for air.
  const surface = useCallback(() => {
    const [vx, vz] = toWorld(swimmer.x, swimmer.z);
    onSurface(vx, vz, swimmer.yaw + site.current.phi);
  }, [onSurface]);
  useEffect(() => {
    const held = new Set<string>();
    const apply = () => {
      const on = (...c: string[]) => (c.some((k) => held.has(k)) ? 1 : 0);
      keys.x = on("KeyD", "ArrowRight") - on("KeyA", "ArrowLeft");
      keys.y = on("KeyW", "ArrowUp") - on("KeyS", "ArrowDown");
      keys.rise = on("Space", "KeyE") - on("ShiftLeft", "ShiftRight", "KeyQ", "KeyC");
      keys.fast = held.has("ControlLeft");
    };
    const down = (e: KeyboardEvent) => {
      if (e.code === "KeyR" || e.code === "Escape") return surface();
      held.add(e.code);
      apply();
      if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      held.delete(e.code);
      apply();
    };
    const blur = () => {
      held.clear();
      apply();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      blur();
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [surface]);

  // Swum out to the edge of what was grown: the water further on is grown round the swimmer, behind a veil of silt.
  const moving = useRef(false);
  const onEdge = useCallback(() => {
    if (moving.current) return;
    moving.current = true;
    setVeil(true);
    window.setTimeout(() => {
      const [vx, vz] = toWorld(swimmer.x, swimmer.z);
      const heading = swimmer.yaw + site.current.phi;
      const next = resite(vx, vz) ?? { ...site.current, vx, vz };
      const above = SURFACE - swimmer.y;
      setSite({ ...next, phi: heading - EYE_YAW });
      const floor = floorAt(EYE[0], EYE[1]);
      Object.assign(swimmer, { x: EYE[0], z: EYE[1], yaw: EYE_YAW, y: clamp(SURFACE - above, floor + 0.3, SURFACE - 0.2) });
      settings.set("current", CURRENT[site.current.kind === "sea" ? "forest" : site.current.kind]);
      setStretch((n) => n + 1);
      window.setTimeout(() => {
        setVeil(false);
        moving.current = false;
      }, 650);
    }, 320);
  }, [resite]);

  const here = site.current;
  return (
    <div className="pointer-events-auto fixed inset-0 z-[70] overflow-hidden" style={{ background: KIND_BACK[kind] }}>
      {ready && (
        <Guard onError={() => setShown(true)}>
          <Canvas
            className="absolute inset-0 touch-none"
            dpr={tier === "high" ? [1, 1.25] : 1}
            camera={{ position: [swimmer.x, swimmer.y, swimmer.z], fov: coarse ? 66 : 60, near: 0.05, far: 160 }}
            gl={async (props) => {
              const renderer = new THREE.WebGPURenderer({ ...(props as object), antialias: false, powerPreference: "high-performance" } as ConstructorParameters<typeof THREE.WebGPURenderer>[0]);
              await renderer.init();
              renderer.setClearColor(0x000000, 1);
              renderer.toneMapping = THREE.ACESFilmicToneMapping;
              return renderer;
            }}
            onCreated={() => window.setTimeout(() => setShown(true), 250)}
          >
            <Swim key={"swim" + stretch} onEdge={onEdge} />
            <Scene key={"water" + stretch} />
            <Post range={5} />
          </Canvas>
          <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(circle at 50% 45%, transparent 55%, rgba(2, 12, 14, 0.5) 100%)" }} />
        </Guard>
      )}

      {/* the veil: going under, and the water being grown further on */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center transition-opacity duration-300" style={{ background: KIND_BACK[kind], opacity: !shown || veil ? 1 : 0 }}>
        {!shown && (
          <>
            <div className="relative mb-5 h-14 w-14">
              <div className="absolute inset-0 animate-ping rounded-full bg-teal-200/20" />
              <div className="absolute inset-3 rounded-full bg-gradient-to-b from-teal-100/70 to-teal-700/40" />
            </div>
            <p className="text-[11px] uppercase tracking-[0.3em] text-teal-50/70">{ready ? "Slipping under" : "Growing the bed"}</p>
            <p className="mt-2 text-xs text-teal-50/40">{here.name || KIND_LABEL[kind]}</p>
          </>
        )}
      </div>

      <Readout kind={here.kind} name={here.name} />

      <div className="absolute right-3 top-3 flex items-center gap-2">
        <button
          onClick={() => {
            sound.setMuted(!muted);
            setMuted(!muted);
          }}
          aria-label="Sound"
          title="Sound"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/30 text-white/80 backdrop-blur-md hover:bg-white/15"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 5 6 9H3v6h3l5 4z" />
            {muted ? <path d="m16 9 5 6m0-6-5 6" /> : <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />}
          </svg>
        </button>
        <button onClick={surface} title="Come up (R)" className="flex h-10 items-center gap-1.5 rounded-full border border-white/20 bg-white/85 px-4 text-[13px] font-semibold text-slate-900 shadow-lg hover:bg-white">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 19V6m-6 6 6-6 6 6" />
          </svg>
          Surface
        </button>
      </div>

      <Stick />
      <div className="absolute bottom-6 right-5 flex flex-col gap-3">
        <Hold dir={1} label="Swim up (Space)">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="m6 15 6-6 6 6" />
          </svg>
        </Hold>
        <Hold dir={-1} label="Swim down (Shift)">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </Hold>
      </div>

      <div className="pointer-events-none absolute bottom-40 left-1/2 w-max max-w-[92vw] -translate-x-1/2 rounded-full sm:bottom-6 sm:max-w-[calc(100vw-20rem)] bg-black/30 px-3.5 py-1.5 text-center text-[11px] text-white/70 backdrop-blur-sm transition-opacity duration-700" style={{ opacity: shown && hint ? 1 : 0 }}>
        {coarse ? "Stick to swim · drag to look · hold a weed to pull it" : "WASD swim · drag to look · Space / Shift up & down · R surface"}
      </div>
    </div>
  );
}
