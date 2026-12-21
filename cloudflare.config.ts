import { createWorkersResponseStoreSelfContainedConfig } from "@vinext/cloudflare/cache/config";
import { bindings, defineConfig, defineWorker, triggers } from "cf/config";

const cache = await createWorkersResponseStoreSelfContainedConfig({
  worker: "everydaypane",
  bucket: "everydaypane-response-store-cache-bodies",
});

export default defineConfig({
  accountId: "358a1840bc1a20fec337b83f294a1054",
  worker: defineWorker({
    ...cache,
    name: "everydaypane",
    entrypoint: "./worker/index.ts",
    compatibilityDate: "2026-12-19",
    compatibilityFlags: ["nodejs_compat"],
    workersDev: true,
    domains: ["everydaypane.com", "www.everydaypane.com"],
    triggers: [triggers.scheduled({ schedule: "0 * * * *" })],
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ...cache.env,
      ASSETS: bindings.assets(),
      IMAGES: bindings.images(),
      DB: bindings.d1({ name: "everydaypane", id: "166f00e8-6848-4957-a036-bcc0ee25a59d" }),
      PHOTOS: bindings.r2({ name: "everydaypane-photos" }),
      CLOUDFLARE: bindings.text("1"),
    },
  }),
});
