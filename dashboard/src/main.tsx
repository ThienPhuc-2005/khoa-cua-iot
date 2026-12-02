import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-sans/700.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-mono/600.css";
import "./index.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";

// Bản cũ (dashboard nối broker bằng mqtt.js) lưu nhật ký ra vào — có UID thẻ — vào localStorage dưới khóa
// này. Bản hiện tại không dùng nữa (lịch sử chỉ ở máy ghi trên server): dọn đi để dữ liệu cũ không nằm lại
// trong trình duyệt sau khi đăng xuất.
try {
  localStorage.removeItem("khoacua.dashboard.v1");
} catch {
  /* trình duyệt chặn lưu trữ: không có gì để dọn */
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
