import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import CloudGate from "./CloudGate";
import "./styles.css";
import "./brand-refresh.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode><CloudGate /></StrictMode>
);
