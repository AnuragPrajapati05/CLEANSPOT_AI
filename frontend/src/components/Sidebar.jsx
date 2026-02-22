function Sidebar({ online, lastUpdated, children }) {
  const statusColor = online ? "#2de39a" : "#ff6b6b";
  const statusText = online ? "ACTIVE" : "OFFLINE";

  return (
    <aside
      style={{
        background: "linear-gradient(180deg, #16253b 0%, #101b2d 100%)",
        border: "1px solid #253755",
        borderRadius: "14px",
        padding: "18px",
        display: "grid",
        gap: "14px",
        alignContent: "start",
      }}
    >
      <h1 style={{ margin: 0, fontSize: "1.5rem" }}>CleanSpot AI</h1>
      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
        <span
          style={{
            width: "10px",
            height: "10px",
            borderRadius: "50%",
            backgroundColor: statusColor,
            boxShadow: `0 0 12px ${statusColor}`,
          }}
        />
        <span style={{ fontWeight: 600 }}>System Status: {statusText}</span>
      </div>
      <div style={{ color: "#9eb2d4", fontSize: "12px" }}>
        Last Updated: {lastUpdated || "Waiting for first sync"}
      </div>
      {children}
    </aside>
  );
}

export default Sidebar;
