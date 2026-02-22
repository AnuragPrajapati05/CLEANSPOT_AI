function AlertBanner({ highAlert, reason, timestamp }) {
  if (!highAlert) {
    return null;
  }

  return (
    <div
      style={{
        background: "linear-gradient(90deg, #691125, #9b1f3b)",
        border: "1px solid #cf4c6b",
        color: "#ffe7ee",
        borderRadius: "12px",
        padding: "14px 16px",
        display: "flex",
        alignItems: "center",
        gap: "10px",
        animation: "pulseAlert 1.2s ease-in-out infinite",
      }}
    >
      <span
        style={{
          width: "12px",
          height: "12px",
          borderRadius: "50%",
          backgroundColor: "#ff4f6d",
          boxShadow: "0 0 14px #ff4f6d",
          animation: "blinkAlert 0.8s linear infinite",
        }}
      />
      <div style={{ display: "grid", gap: "2px" }}>
        <strong>HIGH ALERT</strong>
        <span style={{ fontSize: "13px" }}>{reason || "Abnormal trash pattern detected."}</span>
        <span style={{ fontSize: "12px", color: "#ffc6d3" }}>
          Triggered at: {timestamp ? new Date(timestamp).toLocaleString() : "N/A"}
        </span>
      </div>
    </div>
  );
}

export default AlertBanner;
