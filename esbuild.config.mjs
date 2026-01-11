import esbuild from "esbuild";
import process from "process";

const isProd = process.argv[2] === "production";

esbuild
  .build({
    entryPoints: ["src/main.ts"],
    bundle: true,
    outfile: "main.js",
    sourcemap: isProd ? false : "inline",
    minify: isProd,
    target: "es2020",
    platform: "browser",
    format: "cjs",
    external: ["obsidian"],
    define: {
      "process.env.NODE_ENV": JSON.stringify(isProd ? "production" : "development")
    }
  })
  .catch(() => process.exit(1));
