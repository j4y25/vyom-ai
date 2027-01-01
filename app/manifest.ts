import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "VYOM AI — Intelligence Without Limits",
    short_name: "VYOM AI",
    description:
      "Original multilingual hybrid AI platform with an interactive obsidian voice orb, Sarvam Indian-language intelligence, and document reasoning.",
    start_url: "/",
    display: "standalone",
    background_color: "#08090B",
    theme_color: "#08090B",
    icons: [
      {
        src: "/brand/vyom-silver.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
      {
        src: "/brand/vyom-white.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
