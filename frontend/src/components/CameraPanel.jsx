import { useEffect, useRef, useState } from "react";

function CameraPanel({ apiBaseUrl, onDetection }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const [streaming, setStreaming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const startStream = async () => {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setStreaming(true);
    } catch {
      setError("Camera access denied or unavailable.");
    }
  };

  const stopStream = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setStreaming(false);
  };

  const captureFrame = async () => {
    if (!videoRef.current || !canvasRef.current || busy) return;
    setBusy(true);
    setError("");
    try {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 360;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const image = canvas.toDataURL("image/jpeg", 0.85);

      const response = await fetch(`${apiBaseUrl}/detect-frame`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image,
          camera_id: "browser_cam",
          location: "Mobile/Laptop Camera",
        }),
      });

      const payload = await response.json();
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || payload.message || "Frame detection failed.");
      }
      if (payload.latest_event && onDetection) {
        onDetection(payload.latest_event);
      }
    } catch (captureError) {
      setError(captureError.message || "Unable to capture and process frame.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => () => stopStream(), []);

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
      <h2 style={{ margin: 0 }}>Live Camera Detection</h2>
      <video
        ref={videoRef}
        style={{ width: "100%", maxHeight: "260px", borderRadius: "10px", background: "#09101b" }}
        muted
        playsInline
      />
      <canvas ref={canvasRef} style={{ display: "none" }} />
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
        {!streaming ? (
          <button onClick={startStream} style={buttonStyle}>
            Start Camera
          </button>
        ) : (
          <button onClick={stopStream} style={buttonStyleDanger}>
            Stop Camera
          </button>
        )}
        <button onClick={captureFrame} style={buttonStyle} disabled={!streaming || busy}>
          {busy ? "Processing..." : "Capture & Detect"}
        </button>
      </div>
      {error ? <div style={{ color: "#ff9fb2", fontSize: "13px" }}>{error}</div> : null}
    </section>
  );
}

const buttonStyle = {
  background: "#1d5fbf",
  border: "none",
  color: "#fff",
  borderRadius: "8px",
  padding: "8px 12px",
  cursor: "pointer",
};

const buttonStyleDanger = {
  ...buttonStyle,
  background: "#97344a",
};

export default CameraPanel;
