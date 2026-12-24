export type Theme = "light" | "dark";
export type Choice = Theme | "system";
export const THEME_KEY = "veilpay.theme";
export const PAGE_COLOR: Record<Theme, string> = { dark: "#131517", light: "#e8eef0" };

/** Runs in the head, before anything is painted, so the page never flashes in the other theme. */
export const THEME_SCRIPT = `(()=>{let c;try{c=localStorage.getItem("${THEME_KEY}")}catch{}const t=c==="light"||c==="dark"?c:matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";document.documentElement.dataset.theme=t})()`;
