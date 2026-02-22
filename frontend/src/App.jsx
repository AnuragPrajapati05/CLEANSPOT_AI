import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AlertBanner from "./components/AlertBanner";
import CameraPanel from "./components/CameraPanel";
import ChartPanel from "./components/ChartPanel";
import ErrorFallback from "./components/ErrorFallback";
import HeatmapPanel from "./components/HeatmapPanel";
import RecentDetectionsPanel from "./components/RecentDetectionsPanel";
import Sidebar from "./components/Sidebar";
import StatsCards from "./components/StatsCards";
import UploadPanel from "./components/UploadPanel";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:5000";
const POLL_INTERVAL_ACTIVE_MS = 3000;
const POLL_INTERVAL_BACKGROUND_MS = 9000;

const initialStats = {
  total_events: 0,
  total_trash_count: 0,
  total_trash: 0,
  average_trash_per_event: 0,
  events_per_minute: 0,
  peak_trash_hour: "N/A",
  trend_direction: "flat",
  trend_delta: 0,
  high_alert: false,
  alert_timestamp: null,
  alert_reason: null,
  moving_average_last_10: 0,
};

function App() {
  const [detections, setDetections] = useState([]);
  const [heatmap, setHeatmap] = useState([]);
  const [stats, setStats] = useState(initialStats);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [online, setOnline] = useState(false);
  const [lastUpdated, setLastUpdated] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);
  const refreshTimeout = useRef(null);

  const chartData = useMemo(
    () =>
      detections.slice(-20).map((item, index) => ({
        eventNo: index + 1,
        trash: Number(item?.trash_count ?? 0),
        timestamp: item?.timestamp ?? "",
      })),
    [detections],
  );

  const recentDetections = useMemo(() => detections.slice(-20).reverse(), [detections]);

  const schedulePoll = useCallback(() => {
    if (refreshTimeout.current) {
      clearTimeout(refreshTimeout.current);
    }
    const nextDelay =
      document.visibilityState === "visible" ? POLL_INTERVAL_ACTIVE_MS : POLL_INTERVAL_BACKGROUND_MS;
    refreshTimeout.current = setTimeout(() => {
      setRefreshTick((count) => count + 1);
    }, nextDelay);
  }, []);

  const fetchData = useCallback(
    async (signal) => {
      const [detectionsRes, statsRes, heatmapRes] = await Promise.all([
        fetch(`${API_BASE_URL}/detections`, { signal }),
        fetch(`${API_BASE_URL}/stats`, { signal }),
        fetch(`${API_BASE_URL}/heatmap`, { signal }),
      ]);

      if (!detectionsRes.ok || !statsRes.ok || !heatmapRes.ok) {
        throw new Error("Backend response failed.");
      }

      const [detectionsData, statsData, heatmapData] = await Promise.all([
        detectionsRes.json(),
        statsRes.json(),
        heatmapRes.json(),
      ]);

      const safeDetections = Array.isArray(detectionsData) ? detectionsData : [];
      const safeHeatmap = Array.isArray(heatmapData) ? heatmapData : [];

      setDetections(safeDetections);
      setHeatmap(safeHeatmap);
      setStats({ ...initialStats, ...(statsData ?? {}) });
      setOnline(true);
      setError("");
      setLastUpdated(new Date().toLocaleTimeString());
    },
    [],
  );

  useEffect(() => {
    const controller = new AbortController();
    const run = async () => {
      try {
        await fetchData(controller.signal);
      } catch (fetchError) {
        if (fetchError.name !== "AbortError") {
          setOnline(false);
          setError("Backend unreachable. Displaying last synced state.");
        }
      } finally {
        setLoading(false);
        schedulePoll();
      }
    };
    run();

    const onVisibilityChange = () => schedulePoll();
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      controller.abort();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (refreshTimeout.current) {
        clearTimeout(refreshTimeout.current);
      }
    };
  }, [fetchData, refreshTick, schedulePoll]);

  const appendLatestDetection = useCallback((event) => {
    if (!event?.id) return;
    setDetections((prev) => {
      const exists = prev.some((item) => item.id === event.id);
      return exists ? prev : [...prev, event].slice(-1000);
    });
    setHeatmap((prev) => {
      const exists = prev.some((item) => item.id === event.id);
      return exists ? prev : [...prev, event].slice(-500);
    });
    setRefreshTick((count) => count + 1);
  }, []);

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "radial-gradient(circle at 20% 10%, #14213a, #0a1220 60%)",
        color: "#e8efff",
        fontFamily: "Segoe UI, Tahoma, Geneva, Verdana, sans-serif",
        padding: "20px",
        boxSizing: "border-box",
      }}
    >
      <style>{`
        @keyframes pulseAlert {
          0% { transform: scale(1); }
          50% { transform: scale(1.01); }
          100% { transform: scale(1); }
        }
        @keyframes blinkAlert {
          0% { opacity: 1; }
          50% { opacity: 0.2; }
          100% { opacity: 1; }
        }
      `}</style>

      <div style={{ display: "grid", gap: "18px", gridTemplateColumns: "320px minmax(0, 1fr)" }}>
        <Sidebar online={online} lastUpdated={lastUpdated}>
          <StatsCards stats={stats} />
          {error ? <ErrorFallback message={error} onRetry={() => setRefreshTick((count) => count + 1)} /> : null}
        </Sidebar>

        <main style={{ display: "grid", gap: "18px", alignContent: "start" }}>
          <AlertBanner
            highAlert={Boolean(stats.high_alert)}
            reason={stats.alert_reason}
            timestamp={stats.alert_timestamp}
          />
          <ChartPanel data={chartData} loading={loading} />
          <div style={{ display: "grid", gap: "18px", gridTemplateColumns: "1fr 1fr" }}>
            <HeatmapPanel points={heatmap} loading={loading} />
            <RecentDetectionsPanel items={recentDetections} loading={loading} />
          </div>
          <div style={{ display: "grid", gap: "18px", gridTemplateColumns: "1fr 1fr" }}>
            <CameraPanel apiBaseUrl={API_BASE_URL} onDetection={appendLatestDetection} />
            <UploadPanel apiBaseUrl={API_BASE_URL} onDetection={appendLatestDetection} />
          </div>
        </main>
      </div>
    </div>
  );
}

export default App;
