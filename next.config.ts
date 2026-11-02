import type { NextConfig } from "next";
import { globalHeaders, menuRouteHeaders } from "./src/lib/web/security";

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: "/:path*", headers: globalHeaders() },
      { source: "/menu/:path*", headers: menuRouteHeaders() },
    ];
  },
};

export default nextConfig;
