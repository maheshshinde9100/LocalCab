import "@fontsource-variable/manrope";
import "@fontsource-variable/space-grotesk";
import "maplibre-gl/dist/maplibre-gl.css";
import "./style.css";
import "./rider.css";
export const metadata = {
  icons: { icon: "/icon.svg" },
  title: "LocalCab — City rides",
  authors: [
    { name: "Mahesh Shinde", url: "https://github.com/maheshshinde9100" },
  ],
  description: "Book and track rides across Maharashtra.",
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
