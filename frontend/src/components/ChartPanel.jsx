import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

function ChartPanel({ data, loading }) {
  return (
    <section
      style={{
        background: "linear-gradient(180deg, #16253b 0%, #101b2d 100%)",
        border: "1px solid #253755",
        borderRadius: "14px",
        padding: "16px",
      }}
    >
      <h2 style={{ marginTop: 0, marginBottom: "10px" }}>Live Trash Trend (Last 20 Events)</h2>
      {loading ? (
        <div style={{ height: "300px", background: "#0e1829", borderRadius: "12px", opacity: 0.7 }} />
      ) : data.length === 0 ? (
        <div style={{ minHeight: "300px", display: "grid", placeItems: "center", color: "#9eb2d4" }}>
          No detection data available.
        </div>
      ) : (
        <div style={{ width: "100%", height: "320px" }}>
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 10, right: 20, left: 10, bottom: 0 }}>
              <CartesianGrid stroke="#273a59" strokeDasharray="3 3" />
              <XAxis dataKey="eventNo" stroke="#9eb2d4" />
              <YAxis stroke="#9eb2d4" allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  background: "#0f1b2e",
                  border: "1px solid #2a4062",
                  borderRadius: "10px",
                }}
                labelStyle={{ color: "#d5e3ff" }}
              />
              <Line type="monotone" dataKey="trash" stroke="#42d8ff" strokeWidth={3} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

export default ChartPanel;
