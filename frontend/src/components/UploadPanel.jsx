import { useRef, useState } from "react";

function UploadPanel({ apiBaseUrl, onDetection }) {
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const inputRef = useRef(null);

  const processFile = async (file) => {
    if (!file || busy) return;
    setBusy(true);
    setMessage("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("camera_id", "upload_cam");
      formData.append("location", "Upload Zone");

      const response = await fetch(`${apiBaseUrl}/upload`, {
        method: "POST",
        body: formData,
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || payload.message || "Upload processing failed.");
      }
      setMessage(payload.message || "Upload processed.");
      if (payload.latest_event && onDetection) {
        onDetection(payload.latest_event);
      }
    } catch (uploadError) {
      setMessage(uploadError.message || "Upload failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      style={{
        background: "linear-gradient(180deg, #16253b 0%, #101b2d 100%)",
        border: "1px solid #253755",
        borderRadius: "14px",
        padding: "16px",
        display: "grid",
        gap: "10px",
      }}
    >
      <h2 style={{ margin: 0 }}>Upload Image or Video</h2>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          processFile(event.dataTransfer.files?.[0]);
        }}
        onClick={() => inputRef.current?.click()}
        style={{
          border: `2px dashed ${dragging ? "#56a1ff" : "#355178"}`,
          background: dragging ? "#1a2d49" : "#0f1a2d",
          borderRadius: "10px",
          padding: "18px",
          textAlign: "center",
          color: "#b7c9e8",
          cursor: "pointer",
        }}
      >
        Drag & drop file here, or click to browse
      </div>
      <input
        ref={inputRef}
        type="file"
        style={{ display: "none" }}
        accept="image/*,video/*"
        onChange={(event) => processFile(event.target.files?.[0])}
      />
      {busy ? <div style={{ color: "#8eb5ff" }}>Processing upload...</div> : null}
      {message ? <div style={{ color: "#dce8ff", fontSize: "13px" }}>{message}</div> : null}
    </section>
  );
}

export default UploadPanel;
