import "@primer/primitives/dist/css/primitives.css";
import "@primer/primitives/dist/css/functional/themes/light.css";
import "@primer/primitives/dist/css/functional/themes/dark.css";
import "./styles.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BaseStyles, ThemeProvider } from "@primer/react";
import { App } from "./App.tsx";
import { startPersistence } from "./state/persistence.ts";

const root = document.getElementById("root");
if (!root) throw new Error("#root element missing");

const stopPersistence = startPersistence();
// Bun only allows the direct `import.meta.hot.dispose` form (no optional chaining).
if (import.meta.hot) import.meta.hot.dispose(stopPersistence);

createRoot(root).render(
  <StrictMode>
    <ThemeProvider colorMode="auto">
      <BaseStyles>
        <App />
      </BaseStyles>
    </ThemeProvider>
  </StrictMode>,
);
