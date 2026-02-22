import CountUp from "react-countup";

const card = {
  background: "linear-gradient(180deg, #172842 0%, #111c30 100%)",
  border: "1px solid #2a4062",
  borderRadius: "12px",
  padding: "14px",
};

function trendSymbol(direction) {
  if (direction === "up") return "^";
  if (direction === "down") return "v";
  return "=";
}

function trendColor(direction) {
  if (direction === "up") return "#ff7d7d";
  if (direction === "down") return "#71e49f";
  return "#9eb2d4";
}

function StatsCards({ stats }) {
  return (
    <div style={{ display: "grid", gap: "10px" }}>
      <div style={card}>
        <div style={{ color: "#9eb2d4", fontSize: "12px" }}>Total Events</div>
        <div style={{ fontSize: "30px", fontWeight: 700 }}>
          <CountUp end={stats.total_events ?? 0} duration={0.5} separator="," />
        </div>
      </div>
      <div style={card}>
        <div style={{ color: "#9eb2d4", fontSize: "12px" }}>Total Trash Count</div>
        <div style={{ fontSize: "30px", fontWeight: 700 }}>
          <CountUp end={stats.total_trash_count ?? 0} duration={0.5} separator="," />
        </div>
      </div>
      <div style={card}>
        <div style={{ color: "#9eb2d4", fontSize: "12px" }}>Events / Minute</div>
        <div style={{ fontSize: "22px", fontWeight: 700 }}>
          <CountUp end={stats.events_per_minute ?? 0} duration={0.5} decimals={2} />
        </div>
      </div>
      <div style={card}>
        <div style={{ color: "#9eb2d4", fontSize: "12px" }}>Avg Trash / Event</div>
        <div style={{ fontSize: "22px", fontWeight: 700 }}>
          <CountUp end={stats.average_trash_per_event ?? 0} duration={0.5} decimals={2} />
        </div>
      </div>
      <div style={card}>
        <div style={{ color: "#9eb2d4", fontSize: "12px" }}>Peak Trash Hour</div>
        <div style={{ fontSize: "14px", fontWeight: 700 }}>{stats.peak_trash_hour ?? "N/A"}</div>
      </div>
      <div style={card}>
        <div style={{ color: "#9eb2d4", fontSize: "12px" }}>Trend</div>
        <div style={{ fontSize: "18px", fontWeight: 700, color: trendColor(stats.trend_direction) }}>
          {trendSymbol(stats.trend_direction)} {String(stats.trend_direction || "flat").toUpperCase()} ({stats.trend_delta ?? 0})
        </div>
      </div>
    </div>
  );
}

export default StatsCards;
