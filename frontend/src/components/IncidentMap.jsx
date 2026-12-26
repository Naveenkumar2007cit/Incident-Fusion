import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export default function IncidentMap({ incidents, selectedId, onSelect }) {
  const mapRef = useRef(null);
  const instanceRef = useRef(null);
  const markersRef = useRef([]);

  useEffect(() => {
    if (!mapRef.current || instanceRef.current) return;

    const map = L.map(mapRef.current, {
      center: [12.7825, 79.9835],
      zoom: 15,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
      attribution: "&copy; OpenStreetMap &copy; CARTO",
      maxZoom: 19,
      detectRetina: true,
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

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    if (!incidents || incidents.length === 0) return;

    incidents.forEach((inc) => {
      const isSelected = inc.id === selectedId;
      const color = inc.has_escalated
        ? "#ef4444"
        : inc.has_disputed
        ? "#f59e0b"
        : "#38bdf8";

      const circle = L.circleMarker([inc.latitude, inc.longitude], {
        radius: isSelected ? 14 : 10,
        color: isSelected ? "#ffffff" : color,
        weight: isSelected ? 3 : 2,
        fillColor: color,
        fillOpacity: 0.75,
      }).addTo(map);

      circle.bindPopup(
        `<div style="font-family:sans-serif;font-size:12px;">
          <strong>${inc.title}</strong><br/>
          <span>${inc.location}</span><br/>
          <span>Reports: ${inc.report_count}</span>
        </div>`
      );

      circle.on("click", () => onSelect(inc.id));
      markersRef.current.push(circle);
    });

    const active = incidents.find((i) => i.id === selectedId) || incidents[0];
    if (active) {
      map.setView([active.latitude, active.longitude], 15, { animate: true });
    }
  }, [incidents, selectedId, onSelect]);

  return (
    <div
      ref={mapRef}
      style={{ height: "320px", width: "100%", borderRadius: "10px", overflow: "hidden" }}
    />
  );
}
