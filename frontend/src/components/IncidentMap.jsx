import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export default function IncidentMap({ incidents, selectedId, onSelect, height = "340px" }) {
  const mapRef = useRef(null);
  const instanceRef = useRef(null);
  const layersRef = useRef([]);

  useEffect(() => {
    if (!mapRef.current || instanceRef.current) return;

    const map = L.map(mapRef.current, {
      center: [12.7825, 79.9835],
      zoom: 15,
      zoomControl: true,
    });

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    instanceRef.current = map;

    return () => {
      map.remove();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = instanceRef.current;
    if (!map) return;

    layersRef.current.forEach((l) => l.remove());
    layersRef.current = [];

    if (!incidents || incidents.length === 0) return;

    incidents.forEach((inc) => {
      const isSelected = inc.id === selectedId;
      const color = inc.has_escalated
        ? "#C43D3D"
        : inc.has_disputed
        ? "#B7791F"
        : "#176B5B";

      // Spatio-temporal cluster radius ring (350m)
      const radiusRing = L.circle([inc.latitude, inc.longitude], {
        radius: 350,
        color,
        weight: 1.5,
        dashArray: "5 5",
        fillColor: color,
        fillOpacity: isSelected ? 0.14 : 0.06,
      }).addTo(map);

      const marker = L.circleMarker([inc.latitude, inc.longitude], {
        radius: isSelected ? 13 : 9,
        color: "#FFFFFF",
        weight: 2.5,
        fillColor: color,
        fillOpacity: 0.95,
      }).addTo(map);

      marker.bindPopup(
        `<div style="font-family:sans-serif;font-size:12px;min-width:180px;">
          <strong style="color:${color};">${inc.id}: ${inc.title}</strong><br/>
          <span>${inc.location}</span><br/>
          <span><strong>${inc.report_count}</strong> linked reports</span>
        </div>`
      );

      marker.on("click", () => onSelect(inc.id));
      layersRef.current.push(radiusRing, marker);
    });

    const active = incidents.find((i) => i.id === selectedId) || incidents[0];
    if (active) {
      map.setView([active.latitude, active.longitude], 15, { animate: true });
    }
  }, [incidents, selectedId, onSelect]);

  return (
    <div
      ref={mapRef}
      style={{ height, width: "100%", borderRadius: "8px", overflow: "hidden", border: "1px solid #DDE3DF" }}
    />
  );
}
