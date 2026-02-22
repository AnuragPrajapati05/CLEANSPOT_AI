function RecentDetectionsPanel({ items, loading }) {
  return (
    <section
      style={{
        background: "linear-gradient(180deg, #16253b 0%, #101b2d 100%)",
        border: "1px solid #253755",
        borderRadius: "14px",
        padding: "16px",
      }}
    >
      <h2 style={{ marginTop: 0, marginBottom: "10px" }}>Recent Detections</h2>
      {loading ? (
        <div style={{ height: "180px", background: "#0e1829", borderRadius: "10px", opacity: 0.7 }} />
      ) : items.length === 0 ? (
        <div style={{ color: "#9eb2d4" }}>No recent detections.</div>
      ) : (
        <div style={{ maxHeight: "260px", overflowY: "auto", paddingRight: "6px" }}>
          {items.map((item) => (
            <div
              key={item?.id ?? `${item?.timestamp ?? "unknown"}-${item?.trash_count ?? 0}`}
              style={{
                padding: "10px 0",
                borderBottom: "1px solid #223454",
                display: "grid",
                gap: "2px",
                fontSize: "13px",
              }}
            >
              <span style={{ color: "#c9d9f6" }}>
                {item?.timestamp ? new Date(item.timestamp).toLocaleString() : "Unknown time"}
              </span>
              <span style={{ color: "#8fb4ff" }}>
                Camera: {item?.camera_id ?? "N/A"} | Location: {item?.location ?? "N/A"}
              </span>
              <span style={{ color: "#d8ebff" }}>
                Trash Count: {item?.trash_count ?? 0} | Lat: {item?.latitude ?? "N/A"} | Lng: {item?.longitude ?? "N/A"}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default RecentDetectionsPanel;
