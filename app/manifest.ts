export default function manifest() {
  return {
    name: "LocalCab",
    short_name: "LocalCab",
    start_url: "/",
    display: "standalone" as const,
    theme_color: "#f8f7ef",
    background_color: "#f8f7ef",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
