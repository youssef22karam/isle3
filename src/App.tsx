import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { MapPanel } from "./ui/MapPanel";
import { KIND_COLOUR, KIND_LABEL, getExplore, type DiveSpot, type Explore, type PlaceKind, type SiteData } from "./ui/explore";

// The dive view pulls in three.js and the whole kelp forest: fetched the first time someone goes under.
const DiveView = lazy(() => import("./dive/DiveView").then((m) => ({ default: m.DiveView })));

type Dive = { site: SiteData; yaw: number };

const chrome = "border border-[rgba(160,200,225,0.32)] bg-[rgba(8,18,28,0.62)] text-[#e8f2f8] backdrop-blur-md";

function Icon({ d, size = 18 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}
const ICON = {
  map: "M9 4 3 6.5v13.5L9 17.5l6 2.5 6-2.5V4L15 6.5 9 4Zm0 0v13.5m6-11V20",
  travel: "M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  dive: "M3 8c2 0 2-1.5 4.5-1.5S10 8 12 8s2-1.5 4.5-1.5S19 8 21 8M12 11v8m-3.5-3 3.5 3.5 3.5-3.5"
};

const PLACES: { kind: PlaceKind; label: string }[] = [
  { kind: "beach", label: "Beach" },
  { kind: "lake", label: "Lake" },
  { kind: "river", label: "River" },
  { kind: "swamp", label: "Wetlands" }
];

export default function App() {
  const [ready, setReady] = useState(false);
  const [dive, setDive] = useState<Dive | null>(null);
  const [spot, setSpot] = useState<DiveSpot | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [travelOpen, setTravelOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; id: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const turn = useRef<Record<string, number>>({});

  // Start the island (it draws into #app and builds its own HUD), and know when it is up.
  useEffect(() => {
    const up = () => setReady(true);
    window.addEventListener("isle:ready", up);
    // @ts-ignore -- the island is plain JavaScript modules
    import("./isle/islands-main.js").catch((e) => console.error(e));
    if (getExplore()?.ready) up();
    return () => window.removeEventListener("isle:ready", up);
  }, []);

  const say = useCallback((text: string) => {
    const id = Date.now();
    setToast({ text, id });
    window.setTimeout(() => setToast((t) => (t && t.id === id ? null : t)), 2600);
  }, []);

  // Whether there is water here to dive into: asked a couple of times a second.
  useEffect(() => {
    if (!ready || dive) return;
    const look = () => {
      const ex = getExplore();
      if (!ex || ex.busy) return;
      const next = ex.findDive();
      setSpot((was) => (was && next && was.kind === next.kind && Math.abs(was.depth - next.depth) < 0.5 ? was : next));
    };
    look();
    const t = window.setInterval(look, 500);
    return () => window.clearInterval(t);
  }, [ready, dive]);

  const goUnder = useCallback(() => {
    const ex = getExplore();
    if (!ex || ex.busy) return;
    const found = ex.findDive();
    if (!found) return say("No water deep enough to dive here");
    const site = ex.diveSite(found.vx, found.vz);
    const yaw = ex.where().yaw;
    ex.pause(true);
    setMapOpen(false);
    setTravelOpen(false);
    setDive({ site, yaw });
  }, [say]);

  const comeUp = useCallback(
    async (vx: number, vz: number, yaw: number) => {
      const ex = getExplore();
      setDive(null);
      if (!ex) return;
      ex.pause(false);
      await ex.teleport(vx, vz, { yaw });
    },
    []
  );

  const resite = useCallback((vx: number, vz: number) => getExplore()?.diveSite(vx, vz) ?? null, []);

  const travel = useCallback(
    async (ex: Explore, vx: number, vz: number, opts: { yaw?: number; bank?: boolean; face?: { vx: number; vz: number } }, name: string) => {
      setBusy(true);
      setMapOpen(false);
      setTravelOpen(false);
      try {
        await ex.teleport(vx, vz, opts);
        if (name) say(name);
      } finally {
        setBusy(false);
      }
    },
    [say]
  );

  // Beach / Lake / River / Wetlands: each press goes to the next one of its kind on this island.
  const visit = useCallback(
    (kind: PlaceKind) => {
      const ex = getExplore();
      if (!ex || ex.busy || busy) return;
      const places = ex.places();
      const list = places?.[kind] ?? [];
      if (!places || !list.length) return say(`No ${KIND_LABEL[kind].toLowerCase()} on this island`);
      const key = places.island.key + kind;
      const i = (turn.current[key] ?? 0) % list.length;
      turn.current[key] = i + 1;
      const p = list[i];
      void travel(ex, p.vx, p.vz, kind === "beach" ? { yaw: p.yaw, face: p.face } : { bank: true }, p.name || KIND_LABEL[kind]);
    },
    [busy, say, travel]
  );

  // Keys: M the map, X to dive.
  useEffect(() => {
    if (!ready || dive) return;
    const down = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "KeyM") setMapOpen((o) => !o);
      else if (e.code === "KeyX") goUnder();
      else if (e.code === "Escape") {
        setMapOpen(false);
        setTravelOpen(false);
      }
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [ready, dive, goUnder]);

  useEffect(() => {
    if ((mapOpen || travelOpen) && document.pointerLockElement) document.exitPointerLock?.();
  }, [mapOpen, travelOpen]);

  const ex = ready ? getExplore() : null;
  const round = `pointer-events-auto flex h-[42px] w-[42px] items-center justify-center rounded-full ${chrome} transition-colors hover:bg-[rgba(30,60,84,0.8)]`;

  return (
    <>
      {ready && !dive && (
        <>
          {/* the rail: two round buttons in the top-right corner, nothing else until asked */}
          <div className="absolute right-3 top-3 flex flex-col items-end gap-2">
            <button className={round + (mapOpen ? " !bg-[#2e7fb8]" : "")} onClick={() => (setMapOpen(!mapOpen), setTravelOpen(false))} aria-label="Map" title="Map (M)">
              <Icon d={ICON.map} />
            </button>
            <div className="relative">
              <button className={round + (travelOpen ? " !bg-[#2e7fb8]" : "")} onClick={() => setTravelOpen(!travelOpen)} aria-label="Quick travel" title="Quick travel">
                <Icon d={ICON.travel} />
              </button>
              {travelOpen && (
                <div className={`pointer-events-auto absolute right-[50px] top-0 flex w-[136px] flex-col gap-1 rounded-2xl p-1.5 ${chrome}`}>
                  {PLACES.map((p) => (
                    <button key={p.kind} disabled={busy} onClick={() => visit(p.kind)} className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium hover:bg-white/10 disabled:opacity-50">
                      <span className="h-2.5 w-2.5 rounded-full ring-1 ring-white/30" style={{ background: KIND_COLOUR[p.kind] }} />
                      {p.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* dive: only when there is water to dive into, low in the middle, clear of the stick and the pads */}
          <div className={`absolute bottom-5 left-1/2 -translate-x-1/2 transition-all duration-300 ${spot && !mapOpen ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0"}`}>
            <button onClick={goUnder} title="Dive in (X)" className={`pointer-events-auto flex h-11 items-center gap-2 rounded-full pl-3.5 pr-4 text-[13.5px] font-semibold shadow-lg ${chrome} hover:bg-[rgba(30,60,84,0.85)]`}>
              <Icon d={ICON.dive} size={19} />
              Dive
              {spot && <span className="ml-0.5 h-2.5 w-2.5 rounded-full ring-1 ring-white/30" style={{ background: KIND_COLOUR[spot.kind] }} title={KIND_LABEL[spot.kind]} />}
            </button>
          </div>

          {toast && (
            <div key={toast.id} className={`absolute left-1/2 top-[66px] -translate-x-1/2 whitespace-nowrap rounded-full px-4 py-1.5 text-[13px] font-medium shadow-lg ${chrome}`}>
              {toast.text}
            </div>
          )}

          {mapOpen && ex && <MapPanel ex={ex} busy={busy} onClose={() => setMapOpen(false)} onVisit={visit} onTeleport={(vx, vz, name) => void travel(ex, vx, vz, {}, name)} />}
        </>
      )}

      {dive && (
        <Suspense fallback={<div className="pointer-events-auto fixed inset-0 z-[70] bg-[#04181c]" />}>
          <DiveView start={dive} resite={resite} onSurface={comeUp} />
        </Suspense>
      )}
    </>
  );
}
