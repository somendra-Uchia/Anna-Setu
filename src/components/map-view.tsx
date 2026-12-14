"use client";

import dynamic from "next/dynamic";
import type { MapViewProps } from "./map-view-inner";

const DynamicMap = dynamic(() => import("./map-view-inner"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[360px] rounded-xl border border-[#DCE4DD] bg-[#E8F0EF] flex items-center justify-center text-sm text-[#5D6B63]">
      Loading OpenStreetMap...
    </div>
  ),
});

export type { MapMarker, MapViewProps } from "./map-view-inner";

export function MapView(props: MapViewProps) {
  return <DynamicMap {...props} />;
}
