import { lazyRoute } from "@/app/lazyRoute";
import type { FeatureManifest } from "@/app/features";

const manifest: FeatureManifest = {
  id: "sql",
  routes: [
    {
      path: "/sql",
      area: "sql",
      title: "אקדמיית SQL",
      component: lazyRoute(() => import("./SqlAcademyPage")),
    },
  ],
};
export default manifest;
