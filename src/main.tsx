import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { registerSW } from "./lib/push";
import "./index.css";

// service worker for push notifications; registered after load so it never slows the first paint
window.addEventListener("load", () => void registerSW());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
