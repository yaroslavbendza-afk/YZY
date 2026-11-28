import express, { Router } from "express";
import swagger from "swagger-ui-dist";
import { openApi } from "./openapi.js";

export const docsRoutes = Router();

docsRoutes.get("/openapi.json", (req, res) => res.json(openApi));
docsRoutes.use(
  "/docs/assets",
  express.static(swagger.getAbsoluteFSPath(), {
    index: false,
    redirect: false,
  }),
);
docsRoutes.get("/docs", (req, res) => {
  res.type("html").send(`<!doctype html>
<html lang="uk">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>YZY API | Swagger UI</title>
    <link rel="stylesheet" href="/api/docs/assets/swagger-ui.css">
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="/api/docs/assets/swagger-ui-bundle.js"></script>
    <script>
      SwaggerUIBundle({
        url: "/api/openapi.json",
        dom_id: "#swagger-ui",
        validatorUrl: null,
        withCredentials: true
      });
    </script>
  </body>
</html>`);
});
