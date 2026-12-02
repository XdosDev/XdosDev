import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { siteConfig } from "@shared/site-config";
import App from "./App";

const root = document.documentElement;
root.style.setProperty("--brand", siteConfig.colors.primary);
root.style.setProperty("--brand-foreground", siteConfig.colors.primaryForeground);
document.title = siteConfig.businessName;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
