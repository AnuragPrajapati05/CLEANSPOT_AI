import { useEffect, useMemo } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet.heat";

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: new URL("leaflet/dist/images/marker-icon-2x.png", import.meta.url).href,
  iconUrl: new URL("leaflet/dist/images/marker-icon.png", import.meta.url).href,
  shadowUrl: new URL("leaflet/dist/images/marker-shadow.png", import.meta.url).href,
});

const DEMO_CENTER = [37.7749, -122.4194];
const DEMO_ZOOM = 12;

function HeatLayer({ points }) {
  const map = useMap();

  const heatData = useMemo(() => {
    return points
      .map((point) => {
        const lat = Number(point?.latitude);
        const lng = Number(point?.longitude);
        const trashCount = Number(point?.trash_count ?? 0);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          return null;
        }
        const intensity = Math.min(trashCount / 5, 1);
        return [lat, lng, intensity];
      })
      .filter(Boolean);
  }, [points]);

  useEffect(() => {
    if (!heatData.length) {
      return undefined;
    }

    const layer = L.heatLayer(heatData, {
      radius: 30,
      blur: 20,
      maxZoom: 17,
      gradient: {
        0.2: "#440000",
        0.4: "#880000",
        0.6: "#cc0000",
        0.8: "#ff0000",
        1.0: "#ff1a1a",
      },
    }).addTo(map);

    return () => {
      map.removeLayer(layer);
    };
  }, [heatData, map]);

  return null;
}

function HeatmapPanel({ points, loading }) {
  const mapApiKey = import.meta.env.VITE_MAP_API_KEY;
  const tileUrl = mapApiKey
    ? `https://api.mapbox.com/styles/v1/mapbox/dark-v11/tiles/{z}/{x}/{y}?access_token=${mapApiKey}`
    : "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";
  const tileAttribution = mapApiKey
    ? '(c) <a href="https://www.mapbox.com/about/maps/">Mapbox</a> (c) OpenStreetMap'
    : '(c) <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors (c) CARTO';

  const safePoints = useMemo(() => {
    return points.filter(
      (point) => Number.isFinite(Number(point?.latitude)) && Number.isFinite(Number(point?.longitude)),
    );
  }, [points]);

  return (
    <section
      style={{
        background: "linear-gradient(180deg, #16253b 0%, #101b2d 100%)",
        border: "1px solid #253755",
        borderRadius: "14px",
        padding: "16px",
      }}
    >
      <h2 style={{ marginTop: 0, marginBottom: "10px" }}>Hotspot Heatmap</h2>
      {loading ? (
        <div style={{ height: "300px", background: "#0e1829", borderRadius: "12px", opacity: 0.7 }} />
      ) : (
        <div style={{ height: "320px", borderRadius: "12px", overflow: "hidden" }}>
          <MapContainer center={DEMO_CENTER} zoom={DEMO_ZOOM} style={{ height: "100%", width: "100%" }}>
            <TileLayer
              attribution={tileAttribution}
              url={tileUrl}
              tileSize={mapApiKey ? 512 : 256}
              zoomOffset={mapApiKey ? -1 : 0}
            />
            <HeatLayer points={safePoints} />
            {safePoints.map((point) => (
              <CircleMarker
                key={point.id}
                center={[Number(point.latitude), Number(point.longitude)]}
                radius={Math.max(8, Math.min(12, Number(point.trash_count || 1) * 2))}
                pathOptions={{
                  color: "#ff4d4d",
                  fillColor: "#cc0000",
                  fillOpacity: 0.65,
                  weight: 1.5,
                }}
              >
                <Popup>
                  <div style={{ minWidth: "180px" }}>
                    <div>
                      <strong>Trash:</strong> {point.trash_count}
                    </div>
                    <div>
                      <strong>Camera:</strong> {point.camera_id}
                    </div>
                    <div>
                      <strong>Location:</strong> {point.location}
                    </div>
                    <div>
                      <strong>Time:</strong> {new Date(point.timestamp).toLocaleString()}
                    </div>
                  </div>
                </Popup>
              </CircleMarker>
            ))}
          </MapContainer>
        </div>
      )}
    </section>
  );
}

export default HeatmapPanel;
