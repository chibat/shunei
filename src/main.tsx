import { run } from "remix/spa";
import { LoadingIndicator } from "./App";
import { router } from "./router";

const app = run(router, { fallback: <LoadingIndicator /> });
app.addEventListener("error", (event) => {
  console.error("Remix SPA failed:", event.error);
});
await app.ready();
