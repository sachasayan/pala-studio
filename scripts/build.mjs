import "./pack.mjs";
import fs from "node:fs";
import path from "node:path";
import { build } from "vite";

const modules = path.resolve("node_modules/three");
const bundle = await build({
  root: path.resolve("src"),
  configFile: false,
  logLevel: "error",
  resolve: {
    alias: [
      { find: /^three$/, replacement: modules + "/build/three.webgpu.js" },
      { find: "three/webgpu", replacement: modules + "/build/three.webgpu.js" },
      { find: "three/tsl", replacement: modules + "/build/three.tsl.js" },
      { find: "three/addons", replacement: modules + "/examples/jsm" },
    ],
  },
  build: {
    write: false,
    target: "esnext",
    minify: true,
    lib: {
      entry: path.resolve("src/viewer.js"),
      formats: ["es"],
      fileName: "viewer",
    },
  },
});
const chunks = (Array.isArray(bundle) ? bundle[0] : bundle).output;
if (chunks.length !== 1 || !chunks[0].code)
  throw Error("Expected a single inline viewer bundle");
const html =
  fs
    .readFileSync("src/page.html", "utf8")
    .replace("/*bundle*/", () =>
      chunks[0].code.replaceAll("</script", "<\\/script"),
    ) +
  "<!--" +
  fs.readFileSync(modules + "/LICENSE", "utf8") +
  "-->";
fs.mkdirSync("docs", { recursive: true });
fs.writeFileSync("docs/index.html", html);
fs.writeFileSync("docs/.nojekyll", "");
console.log("Built docs/index.html");
