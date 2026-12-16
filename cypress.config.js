import { fileURLToPath } from "node:url";
import registerCodeCoverageTasks from "@cypress/code-coverage/task";
import { defineConfig } from "cypress";
import { createInstrumenter } from "istanbul-lib-instrument";
import { normalizePath } from "vite";

const sourceDirectory = normalizePath(
  fileURLToPath(new URL("./src/", import.meta.url)),
);
const instrumenter = createInstrumenter({
  esModules: true,
  parserPlugins: ["jsx"],
  produceSourceMap: true,
  coverageGlobalScope: "globalThis",
  coverageGlobalScopeFunc: false,
});

const componentCoverage = {
  name: "yzy-component-coverage",
  enforce: "pre",
  transform(code, id) {
    if (
      !id.startsWith(sourceDirectory) ||
      !id.endsWith(".jsx") ||
      id === `${sourceDirectory}app/main.jsx`
    )
      return;
    return {
      code: instrumenter.instrumentSync(code, id),
      map: instrumenter.lastSourceMap(),
    };
  },
};

export default defineConfig({
  component: {
    devServer: {
      framework: "react",
      bundler: "vite",
      viteConfig: {
        plugins: [componentCoverage],
      },
    },
    specPattern: "cypress/component/**/*.cy.jsx",
    viewportWidth: 1280,
    viewportHeight: 800,
    setupNodeEvents: registerCodeCoverageTasks,
  },
  e2e: {
    baseUrl: "http://localhost:5173",
    supportFile: false,
    specPattern: "cypress/e2e/**/*.cy.{js,jsx,ts,tsx}",
    video: false,
  },
});
