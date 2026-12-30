import "@fontsource-variable/manrope";
import "@fontsource-variable/space-grotesk";
import "maplibre-gl/dist/maplibre-gl.css";
import "./style.css";
export const metadata = {
  icons: { icon: "/icon.svg" },
  title: "LocalCab — City rides",
  description: "Book and track local cabs in Pune and Mumbai.",
  referrer: "no-referrer",
};
export const viewport = { themeColor: "#f8f7ef" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
