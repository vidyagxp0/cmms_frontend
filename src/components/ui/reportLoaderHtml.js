/**
 * Stand-alone HTML version of the branded AuthLoader, shown in the new tab
 * that opens while a report / certificate is being generated.
 * Kept in its own module so the app's first-screen bundle (which contains
 * <AuthLoader/>) does not carry this page builder.
 */
import { AUTH_LOADER_STYLES, LOADER_COMPANY_NAME, LOADER_LOGO_SRC } from "./authLoaderTheme";

/* ------------------------------------------------------------------ */
/* Stand-alone page for the report / certificate tab                  */
/* ------------------------------------------------------------------ */

const LOADER_TEXT = {
    report: {
        title: "Generating Report…",
        messages: ["Generating report", "Preparing your document"],
    },
    certificate: {
        title: "Loading Certificate…",
        messages: ["Loading certificate", "Preparing your document"],
    },
    audit: {
        title: "Generating Audit Report…",
        messages: ["Generating audit report", "Preparing your document"],
    },
};

// Plain-CSS equivalents of the Tailwind utilities used by <AuthLoader/>,
// plus a CSS-only rotation of the two status messages (no JS in the tab).
const PAGE_STYLES = `
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; width: 100%; height: 100%; }
body {
    overflow: hidden;
    font-family: Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
    -webkit-font-smoothing: antialiased;
}
.al-root {
    position: fixed; inset: 0; z-index: 9999;
    display: flex; align-items: center; justify-content: center;
    overflow: hidden; background: #FCFBF9;
}
.al-grid { position: absolute; inset: 0; }
.al-content { position: relative; display: flex; flex-direction: column; align-items: center; }
.al-logo-box { position: relative; margin-bottom: 28px; }
.al-logo-wrap { position: relative; }
.al-logo-img { position: relative; display: block; height: 64px; width: auto; object-fit: contain; }
.al-name-box { position: relative; margin-bottom: 8px; }
.al-name {
    position: relative; margin: 0; white-space: nowrap;
    font-size: 17px; font-weight: 600; text-transform: uppercase;
    letter-spacing: 0.32em; color: #00666B;
}
.sr-only {
    position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
    overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
}
.al-divider { margin-bottom: 32px; display: flex; align-items: center; gap: 8px; }
.al-line { height: 1px; width: 40px; }
.al-line-l { background: linear-gradient(to right, transparent, rgba(0,166,172,0.6)); }
.al-line-r { background: linear-gradient(to left, transparent, rgba(0,166,172,0.6)); }
.al-diamond { height: 4px; width: 4px; transform: rotate(45deg); background: #00A6AC; }
.al-track {
    position: relative; height: 2px; width: 176px; overflow: hidden;
    border-radius: 9999px; background: rgba(226,232,240,0.7);
}
.al-status {
    position: relative; margin-top: 20px; display: flex;
    height: 16px; width: 288px; align-items: center; justify-content: center;
}
.al-msg-text {
    position: absolute; inset: 0; margin: 0;
    display: flex; align-items: center; justify-content: center;
    font-size: 11px; font-weight: 500; text-transform: uppercase;
    letter-spacing: 0.24em; color: #64748B;
    opacity: 0; animation: rl-cycle 4.8s cubic-bezier(0.22, 1, 0.36, 1) infinite;
}
.al-msg-text.rl-second { animation-delay: 2.4s; }
.al-dots { margin-left: 4px; display: inline-flex; align-items: center; }
.al-dots .al-dot { display: inline-block; }
@keyframes rl-cycle {
    0%        { opacity: 0; transform: translateY(6px); filter: blur(4px); }
    10%, 45%  { opacity: 1; transform: none; filter: none; }
    50%, 100% { opacity: 0; transform: none; filter: none; }
}
@media (prefers-reduced-motion: reduce) {
    .al-msg-text { animation: none; opacity: 1; }
    .al-msg-text.rl-second { display: none; }
}
`;

/**
 * Full HTML document of the branded loader, for `window.document.write()`.
 * @param {"report"|"certificate"|"audit"} kind
 */
export const buildReportLoaderHtml = (kind = "report") => {
    const text = LOADER_TEXT[kind] || LOADER_TEXT.report;
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const logo = `${origin}${LOADER_LOGO_SRC}`;

    const letters = LOADER_COMPANY_NAME.split("")
        .map(
            (ch, i) =>
                `<span class="al-letter" style="animation-delay:${(0.35 + i * 0.045).toFixed(3)}s">${ch === " " ? "&nbsp;" : ch}</span>`
        )
        .join("");

    const dots =
        `<span class="al-dots"><span class="al-dot"></span>` +
        `<span class="al-dot" style="animation-delay:0.15s"></span>` +
        `<span class="al-dot" style="animation-delay:0.3s"></span></span>`;

    const [first, second] = text.messages;

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${text.title}</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap" />
<style>${PAGE_STYLES}${AUTH_LOADER_STYLES}</style>
</head>
<body>
<div class="al-root" role="status" aria-live="polite" aria-label="${text.title}" style="--al-logo:url('${logo}')">
    <div class="al-orb al-orb-1" aria-hidden="true"></div>
    <div class="al-orb al-orb-2" aria-hidden="true"></div>
    <div class="al-grid" aria-hidden="true"></div>
    <div class="al-content">
        <div class="al-logo-box">
            <div class="al-halo" aria-hidden="true"></div>
            <div class="al-logo-wrap">
                <img class="al-logo-img" src="${logo}" alt="${LOADER_COMPANY_NAME}" draggable="false" />
                <span class="al-sheen" aria-hidden="true"></span>
            </div>
        </div>
        <div class="al-name-box">
            <h1 class="al-name">
                <span class="sr-only">${LOADER_COMPANY_NAME}</span>
                <span aria-hidden="true">${letters}</span>
                <span class="al-name-shine" aria-hidden="true">${LOADER_COMPANY_NAME}</span>
            </h1>
        </div>
        <div class="al-divider" aria-hidden="true">
            <span class="al-line al-line-l"></span>
            <span class="al-diamond"></span>
            <span class="al-line al-line-r"></span>
        </div>
        <div class="al-track"><div class="al-bar"></div></div>
        <div class="al-status">
            <p class="al-msg-text">${first}${dots}</p>
            <p class="al-msg-text rl-second" aria-hidden="true">${second}${dots}</p>
        </div>
    </div>
</div>
</body>
</html>`;
};
