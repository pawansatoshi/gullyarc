/** Official production origin. All shareable links, canonical URLs and the sitemap use this, never window.location. */
export const SITE_URL = "https://gullyarc.vercel.app";
export const SITE_NAME = "GullyArc";
export const TAGLINE = "Indian Roots. Global Gaming.";
export const TAGLINE_HI = "अपनी गली, अपना खेल।";
export const FOUNDER = "Pawansatoshi";
export const REPO_URL = "https://github.com/pawansatoshi/gullyarc";

export function shareUrl(path: string): string {
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
