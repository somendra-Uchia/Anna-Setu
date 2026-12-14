"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  title: string;
  subtitle?: string;
  type: "pickup" | "drop" | "user" | "selected";
  onClick?: () => void;
}

export interface MapViewProps {
  center: [number, number];
  zoom?: number;
  markers?: MapMarker[];
  radiusKm?: number;
  routeLine?: [[number, number], [number, number]] | null;
  onPickLocation?: (lat: number, lng: number) => void;
  heightClass?: string;
}

function makeIcon(type: MapMarker["type"]) {
  const palette = {
    pickup: { bg: "#216A4A", ring: "#E3F1E7", label: "P" },
    drop: { bg: "#1B5254", ring: "#E8F0EF", label: "D" },
    user: { bg: "#173F32", ring: "#FCEFD7", label: "•" },
    selected: { bg: "#B8423A", ring: "#FBE9E7", label: "★" },
  }[type];

  return L.divIcon({
    className: "annasetu-marker",
    html: `<div style="width:30px;height:30px;border-radius:9999px;background:${palette.bg};color:#fff;border:3px solid ${palette.ring};box-shadow:0 3px 10px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;">${palette.label}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -14],
  });
}

export default function MapViewInner({
  center,
  zoom = 12,
  markers = [],
  radiusKm,
  routeLine,
  onPickLocation,
  heightClass = "h-[360px]",
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center,
      zoom,
      scrollWheelZoom: true,
    });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setView(center, map.getZoom() || zoom);
  }, [center, zoom]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const handler = (e: L.LeafletMouseEvent) => {
      if (onPickLocation) {
        onPickLocation(
          Math.round(e.latlng.lat * 100000) / 100000,
          Math.round(e.latlng.lng * 100000) / 100000
        );
      }
    };
    map.on("click", handler);
    return () => {
      map.off("click", handler);
    };
  }, [onPickLocation]);

  useEffect(() => {
    const layer = layerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;
    layer.clearLayers();

    if (radiusKm && radiusKm > 0) {
      L.circle(center, {
        radius: radiusKm * 1000,
        color: "#216A4A",
        weight: 1.5,
        fillColor: "#2E8058",
        fillOpacity: 0.08,
        dashArray: "6 6",
      }).addTo(layer);
    }

    if (routeLine) {
      L.polyline(routeLine, {
        color: "#216A4A",
        weight: 3,
        dashArray: "8 6",
        opacity: 0.85,
      })
        .bindTooltip("Approx. straight-line path (not road ETA)")
        .addTo(layer);
    }

    for (const m of markers) {
      const marker = L.marker([m.lat, m.lng], { icon: makeIcon(m.type) });
      const popupHtml = `<div style="min-width:160px"><div style="font-weight:600;color:#173F32">${escapeHtml(m.title)}</div>${
        m.subtitle ? `<div style="font-size:12px;color:#5D6B63;margin-top:2px">${escapeHtml(m.subtitle)}</div>` : ""
      }</div>`;
      marker.bindPopup(popupHtml);
      if (m.onClick) {
        marker.on("click", m.onClick);
      }
      marker.addTo(layer);
    }
  }, [markers, radiusKm, routeLine, center]);

  return (
    <div className="relative w-full">
      <div
        ref={containerRef}
        className={`w-full ${heightClass} rounded-xl border border-[#DCE4DD] bg-[#E8F0EF]`}
      />
      {onPickLocation && (
        <div className="mt-1.5 text-xs text-[#5D6B63]">
          Tip: Click anywhere on the map to place the exact pin.
        </div>
      )}
    </div>
  );
}

function escapeHtml(str: string): string {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
