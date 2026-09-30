import { createRoot } from "react-dom/client";
import { App } from "./app/app";
import "./style.css";

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Missing control-panel root element");
createRoot(rootElement).render(<App />);
