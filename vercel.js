const api = URL.parse(process.env.API_ORIGIN ?? "");
if (api?.protocol !== "https:" || api.href !== `${api.origin}/`) {
  throw new Error(
    "Set API_ORIGIN to the HTTPS address of your Express service, without a path.",
  );
}

export const config = {
  framework: "vite",
  installCommand: "CYPRESS_INSTALL_BINARY=0 npm ci --include=dev",
  buildCommand: "npm run build",
  outputDirectory: "dist",
  rewrites: [
    { source: "/api/:path*", destination: `${api.origin}/api/:path*` },
    { source: "/(.*)", destination: "/index.html" },
  ],
};
