function ErrorFallback({ message, onRetry }) {
  return (
    <div
      style={{
        background: "#3b1d28",
        border: "1px solid #7a3048",
        color: "#ffd7e2",
        borderRadius: "10px",
        padding: "10px",
        fontSize: "13px",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: "12px",
      }}
    >
      <span>{message}</span>
      <button
        onClick={onRetry}
        style={{
          border: "none",
          borderRadius: "8px",
          padding: "6px 10px",
          background: "#b24662",
          color: "#fff",
          cursor: "pointer",
        }}
      >
        Retry
      </button>
    </div>
  );
}

export default ErrorFallback;
