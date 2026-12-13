import { createRoot } from "react-dom/client";
import { FoundationStatus } from "./foundation-status";
import { ProjectProvider } from "./project-context";
import "./style.css";

const root = document.getElementById("root");
if (!root) throw new Error("Application root is missing.");
createRoot(root).render(<ProjectProvider><FoundationStatus /></ProjectProvider>);
