// @ts-check
/** @file The first script of the page: starts the design this device has chosen, and loads only that one. */
import { chosenDesign } from "@/lib/design";

if (chosenDesign() === "earlier") import("@/start.jsx?earlier");
else import("@/start.jsx");
