"use client";
import { useEffect, useRef, useState } from "react";
import { Crosshair, Layers, Plus, Minus, Flag } from "lucide-react";
import type { Map as GLMap } from "maplibre-gl";
import type { Place, Point } from "@/lib/model";
const xy = (p: Point): [number, number] => [p.lng, p.lat];
function CityBlocks() {
  let n = 47;
  function rand() {
    n = (n * 16807) % 2147483647;
    return n / 2147483647;
  }
  return (
    <svg
      className="blocks"
      viewBox="0 0 1000 800"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
    >
      <rect width="1000" height="800" fill="#fdfbf4" />
      <g transform="rotate(-21 500 400) skewX(9)">
        {Array.from({ length: 238 }, (_, i) => {
          const x = (i % 14) * 109 - 320,
            y = Math.floor(i / 14) * 81 - 200,
            park = rand() < 0.11;
          return (
            <g key={i} transform={"translate(" + x + "," + y + ")"}>
              <rect
                width="100"
                height="73"
                rx="6"
                fill={park ? "#bcd8b2" : "#e9e6dc"}
              />
              {Array.from({ length: park ? 15 : 6 }, (_, j) => {
                const a = rand(),
                  b = rand();
                if (park)
                  return (
                    <circle
                      key={j}
                      cx={a * 90 + 5}
                      cy={b * 60 + 6}
                      r={3 + rand() * 5}
                      fill="#93bf94"
                      opacity=".68"
                    />
                  );
                const w = 14 + a * 13,
                  h = 10 + b * 13,
                  z = rand() > 0.87 ? 16 : 4;
                return (
                  <g
                    key={j}
                    transform={
                      "translate(" +
                      (6 + (j % 3) * 30) +
                      "," +
                      (12 + Math.floor(j / 3) * 32) +
                      ")"
                    }
                  >
                    <rect
                      x="-4"
                      y="2"
                      width={w + 3}
                      height={h}
                      fill="#dad8ce"
                    />
                    <rect width={w} height={h} fill="#d1cfc5" />
                    <rect y={-z} width={w} height={h} fill="#f4f1e9" />
                  </g>
                );
              })}
            </g>
          );
        })}
      </g>
      <path
        d="M-40 165Q120 240 290 165T650 123T1050 40"
        stroke="#abd8e7"
        strokeWidth="64"
        fill="none"
      />
      <path
        d="M-20 740L430 513L612 508L1050 299M370 -20L435 517L596 850M-10 303L765 356L1040 710"
        fill="none"
        stroke="#fffdf8"
        strokeWidth="18"
      />
    </svg>
  );
}
const background = <CityBlocks />;
export default function Street({
  a,
  b,
  path,
  driver,
  points = [],
  onPick,
  person,
  locate,
  vehicle,
  preview = false,
}: {
  preview?: boolean;
  person?: Point;
  locate?: () => void;
  vehicle: string;
  a: Place;
  b: Place;
  path?: number[][];
  driver?: Point | null;
  points?: Point[];
  onPick?: (p: Place) => void;
}) {
  const host = useRef<HTMLDivElement>(null),
    car = useRef<HTMLDivElement>(null),
    map = useRef<GLMap | null>(null),
    click = useRef(onPick);
  click.current = onPick;
  const [live, setLive] = useState(false),
    [pitch, setPitch] = useState(true),
    [zoom, setZoom] = useState(1),
    [, redraw] = useState(0);
  const xs = path?.map((p) => p[0]) || [],
    ys = path?.map((p) => p[1]) || [];
  const lng1 = Math.min(a.lng, b.lng, driver?.lng ?? a.lng, ...xs),
    lng2 = Math.max(a.lng, b.lng, driver?.lng ?? a.lng, ...xs),
    lat1 = Math.min(a.lat, b.lat, driver?.lat ?? a.lat, ...ys),
    lat2 = Math.max(a.lat, b.lat, driver?.lat ?? a.lat, ...ys);
  function fit(m = map.current) {
    setZoom(1);
    if (!m || !host.current) return;
    const offset = -host.current.offsetLeft,
      w = host.current.clientWidth - offset,
      h = host.current.clientHeight;
    if (m.getLayer("buildings"))
      m.setLayoutProperty(
        "buildings",
        "visibility",
        pitch ? "visible" : "none",
      );
    m.fitBounds(
      [
        [lng1, lat1],
        [lng2, lat2],
      ],
      {
        padding: {
          left: offset + Math.min(132, w * 0.22),
          right: Math.min(167, w * 0.31),
          top: Math.max(86, h * 0.23),
          bottom: Math.max(58, h * 0.18),
        },
        maxZoom: 16,
        duration: 400,
        pitch: pitch ? 43 : 0,
      },
    );
  }
  useEffect(() => {
    let gone = false,
      cleanup: (() => void) | undefined;
    if (pitch)
      import("./car")
        .then((t) => {
          if (!gone && car.current)
            cleanup = t.vehicleModel(car.current, vehicle);
        })
        .catch(() => {});
    return () => {
      gone = true;
      cleanup?.();
    };
  }, [pitch, vehicle, !!driver]);
  useEffect(() => {
    let gone = false;
    import("maplibre-gl")
      .then((gl) => {
        if (gone || !host.current) return;
        gl.setWorkerUrl("/map-worker.mjs");
        const m = new gl.Map({
          container: host.current,
          center: xy(a),
          zoom: 14,
          pitch: 43,
          attributionControl: false,
          style: {
            version: 8,
            sources: {
              city: {
                type: "vector",
                url: "https://tiles.openfreemap.org/planet",
              },
            },
            glyphs:
              "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
            layers: [
              {
                id: "paper",
                type: "background",
                paint: { "background-color": "#eae8df" },
              },
              ...["landcover", "park", "water"].map((id) => ({
                id,
                type: "fill" as const,
                source: "city",
                "source-layer": id,
                paint: { "fill-color": id === "water" ? "#a3d5e6" : "#bcd9ae" },
              })),
              {
                id: "roads",
                type: "line",
                source: "city",
                "source-layer": "transportation",
                paint: {
                  "line-color": "#fffef9",
                  "line-width": [
                    "interpolate",
                    ["linear"],
                    ["zoom"],
                    10,
                    1,
                    16,
                    [
                      "match",
                      ["get", "class"],
                      ["primary", "secondary", "trunk", "motorway"],
                      21,
                      8,
                    ],
                  ],
                },
              },
              {
                id: "buildings",
                type: "fill-extrusion",
                source: "city",
                "source-layer": "building",
                paint: {
                  "fill-extrusion-color": "#e1ddd1",
                  "fill-extrusion-height": [
                    "min",
                    65,
                    ["coalesce", ["get", "render_height"], 8],
                  ],
                  "fill-extrusion-opacity": 0.8,
                },
              },
              ...["transportation_name", "place"].map((id, i) => ({
                id,
                type: "symbol" as const,
                source: "city",
                "source-layer": id,
                layout: {
                  "symbol-placement": i
                    ? ("point" as const)
                    : ("line" as const),
                  "text-field": [
                    "coalesce",
                    ["get", "name:en"],
                    ["get", "name"],
                    "",
                  ] as import("maplibre-gl").ExpressionSpecification,
                  "text-font": ["Noto Sans Regular"],
                  "text-size": i ? 14 : 11,
                },
                paint: {
                  "text-color": "#67695e",
                  "text-halo-color": "#faf9f1",
                  "text-halo-width": 2,
                },
              })),
            ],
          },
        });
        map.current = m;
        fit(m);
        m.on("idle", () => {
          if (m.queryRenderedFeatures({ layers: ["roads"] }).length)
            setLive(true);
        });
        m.on("webglcontextlost", () => setLive(false));
        m.on("move", () => redraw((x) => x + 1));
        m.on("sourcedata", (e) => {
          if (e.sourceId === "city" && e.tile && e.tile.state === "loaded")
            setLive(true);
        });
        m.on("click", (e) =>
          click.current?.({
            lat: e.lngLat.lat,
            lng: e.lngLat.lng,
            name:
              "Map pin · " +
              e.lngLat.lat.toFixed(4) +
              ", " +
              e.lngLat.lng.toFixed(4),
          }),
        );
      })
      .catch(() => {});
    return () => {
      gone = true;
      map.current?.remove();
      map.current = null;
    };
  }, []);
  useEffect(() => {
    fit();
    const resize = () => {
      map.current?.resize();
      fit();
    };
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [a.lng, a.lat, b.lng, b.lat, pitch, live, !!driver, path?.length]);
  function project(p: Point) {
    if (live && map.current && host.current) {
      const v = map.current.project(xy(p));
      return [
        ((v.x + host.current.offsetLeft) /
          (host.current.clientWidth + host.current.offsetLeft)) *
          100,
        (v.y / host.current.clientHeight) * 100,
      ];
    }
    return [
      50 +
        ((p.lng - (lng1 + lng2) / 2) / Math.max(0.001, lng2 - lng1)) *
          53 *
          zoom,
      52 -
        ((p.lat - (lat1 + lat2) / 2) / Math.max(0.001, lat2 - lat1)) *
          41 *
          zoom,
    ];
  }
  const start = project(a),
    end = project(b);
  const position = ([x, y]: number[]) => ({ left: x + "%", top: y + "%" });
  const marker = driver ? project(driver) : start;
  const width = host.current
    ? host.current.clientWidth + host.current.offsetLeft
    : 800;
  const height = host.current?.clientHeight || 500;
  const close = (p: number[], v: number[], dx: number, dy: number) =>
    Math.abs(p[0] - v[0]) * width < dx * 100 &&
    Math.abs(p[1] - v[1]) * height < dy * 100;
  const atPickup = person && close(start, project(person), 38, 55);
  const collision = close(start, end, width < 530 ? 145 : 225, 88);
  function vehiclePosition() {
    const [x, y] = marker;
    const overlap =
      (person && close(marker, project(person), 48, 50)) ||
      close(marker, start, 30, 34) ||
      close(marker, end, 30, 34);
    if (!overlap) return position(marker);
    const dx = width < 530 ? 35 : 48;
    return {
      left: "calc(" + x + "% + " + (x > 60 ? -dx : dx) + "px)",
      top: "calc(" + y + "% + 12px)",
    };
  }
  const line = (arr: number[][]) =>
    arr.map(([lng, lat]) => project({ lng, lat }).join(",")).join(" ");
  const route =
    path && path.length > 2
      ? line(path)
      : live
        ? [start, end].join(" ")
        : [
            start,
            [start[0] + (end[0] - start[0]) * 0.4, start[1] - 8],
            [start[0] + (end[0] - start[0]) * 0.48, end[1] + 7],
            end,
          ].join(" ");
  function adjust(n: number) {
    if (live) map.current?.zoomTo(map.current.getZoom() + n);
    else setZoom((z) => Math.max(0.5, Math.min(1.6, z + n * 0.2)));
  }
  return (
    <section
      className={
        "map" + (atPickup ? " atPickup" : "") + (collision ? " crowded" : "")
      }
      aria-label="Ride route"
    >
      <div
        ref={host}
        className="surface"
        style={{ pointerEvents: live ? "auto" : "none" }}
      />
      {!live && (
        <div
          className="diagram"
          style={{
            transform: "scale(" + zoom + ") " + (pitch ? "" : "rotate(6deg)"),
          }}
        >
          {background}
        </div>
      )}
      <svg className="route" viewBox="0 0 100 100" preserveAspectRatio="none">
        <polyline points={route} stroke="white" strokeWidth="12" />
        <polyline points={route} stroke="#242924" strokeWidth="7" />
        <polyline
          points={route}
          stroke="#ff6039"
          strokeWidth="3"
          strokeDasharray="4 19"
          className="dash"
        />
        <polyline
          points={line(points.map(xy))}
          stroke="#00866e"
          strokeWidth="5"
        />
      </svg>
      <div className="pin" style={position(start)}>
        <span title={a.name}>
          <i />
          <bdi>{a.name}</bdi>
        </span>
      </div>
      <div className="pin dest" style={position(end)}>
        <span title={b.name}>
          <Flag size={16} fill="currentColor" />
          <bdi>{b.name}</bdi>
        </span>
      </div>
      <div
        hidden={!preview && !driver}
        className="moving"
        role="img"
        aria-label={(driver ? "Driver" : "Selected vehicle") + " · " + vehicle}
        style={vehiclePosition()}
      >
        <div ref={car} className="model" />
        <img
          src={
            vehicle === "AUTO"
              ? "/auto.svg"
              : vehicle === "BIKE"
                ? "/bike.svg"
                : "/cab.svg"
          }
          className={vehicle === "NON_AC" ? "silver" : ""}
          alt=""
        />
      </div>
      {person && (
        <div
          className="personPin"
          role="img"
          aria-label="Your GPS location"
          style={position(project(person))}
        >
          <svg viewBox="0 0 38 54" width="38" height="54">
            <ellipse
              cx="19"
              cy="49"
              rx="15"
              ry="4"
              fill="#174739"
              opacity=".27"
            />
            <path
              d="M14 29L13 46M24 29L25 46"
              stroke="#123b35"
              strokeLinecap="round"
              strokeWidth="7"
            />
            <path
              d="M6 31Q5 16 15 16H23Q33 16 32 31"
              fill="#086c5e"
              stroke="#07564c"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <rect x="11" y="15" width="16" height="19" fill="#16a289" rx="5" />
            <circle cx="19" cy="9" r="8" fill="#f7b281" />
            <path d="M11 10Q9 -2 20 1Q29 1 27 11L23 5L12 8" fill="#263632" />
          </svg>
        </div>
      )}
      <div className="controls">
        {locate && (
          <button
            aria-label="Locate me"
            onClick={() => {
              locate();
              if (person && live && map.current) {
                map.current.easeTo({
                  center: xy(person),
                  zoom: 16,
                  offset: [-(host.current?.offsetLeft || 0) / 2, 0],
                });
              }
            }}
          >
            <Crosshair />
          </button>
        )}
        <button
          className="pitch"
          aria-label={pitch ? "Switch to 2D" : "Switch to 3D"}
          onClick={() => setPitch(!pitch)}
        >
          <Layers size={18} />
          {pitch ? "2D" : "3D"}
        </button>
        <button aria-label="Zoom in" onClick={() => adjust(1)}>
          <Plus />
        </button>
        <button aria-label="Zoom out" onClick={() => adjust(-1)}>
          <Minus />
        </button>
        <button aria-label="Centre route" onClick={() => fit()}>
          Fit
        </button>
      </div>
      <small className="credits">
        {live ? (
          <>
            <a href="https://openfreemap.org">OpenFreeMap</a> ·{" "}
            <a href="https://openmaptiles.org">OpenMapTiles</a> ·{" "}
            <a href="https://www.openstreetmap.org/copyright">
              © OpenStreetMap contributors
            </a>
          </>
        ) : (
          "Route diagram · streets unavailable"
        )}
      </small>
    </section>
  );
}
