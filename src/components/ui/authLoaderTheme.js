/**
 * Shared look of the branded "AuthLoader" screen.
 *
 *  - AUTH_LOADER_STYLES: the loader's animation/visual CSS. Used by the React
 *    <AuthLoader/> (boot screen) and by the report/certificate pop-up window,
 *    so both always look the same.
 *  - The stand-alone page for the report/certificate tab is built in
 *    ./reportLoaderHtml.js from these same styles.
 */

export const LOADER_LOGO_SRC = "/shilpaimage.png";
export const LOADER_COMPANY_NAME = "Shilpa Medicare Ltd";

export const AUTH_LOADER_STYLES = `
.al-content { animation: al-enter 0.9s cubic-bezier(0.22, 1, 0.36, 1) both; }

/* Ambient orbs */
.al-orb { position: absolute; border-radius: 9999px; filter: blur(70px); pointer-events: none; }
.al-orb-1 {
    width: 560px; height: 560px; top: -200px; left: -160px;
    background: radial-gradient(circle, rgba(0,166,172,0.20), transparent 65%);
    animation: al-drift-1 16s ease-in-out infinite alternate;
}
.al-orb-2 {
    width: 500px; height: 500px; bottom: -200px; right: -140px;
    background: radial-gradient(circle, rgba(100,116,139,0.18), transparent 65%);
    animation: al-drift-2 18s ease-in-out infinite alternate;
}

/* Fine dot texture, faded at edges */
.al-grid {
    background-image: radial-gradient(rgba(15,23,42,0.07) 1px, transparent 1px);
    background-size: 22px 22px;
    -webkit-mask-image: radial-gradient(ellipse at center, #000 20%, transparent 65%);
            mask-image: radial-gradient(ellipse at center, #000 20%, transparent 65%);
}

/* Logo */
.al-halo {
    position: absolute; inset: -32px -48px; border-radius: 9999px;
    background: radial-gradient(closest-side, rgba(0,166,172,0.14), transparent);
    animation: al-breathe 3.6s ease-in-out infinite;
}
.al-logo-wrap { animation: al-float 5s ease-in-out infinite; }

/* Light sweep clipped to the logo's own shape */
.al-sheen {
    position: absolute; inset: 0; pointer-events: none;
    background: linear-gradient(110deg, transparent 38%, rgba(255,255,255,0.85) 50%, transparent 62%);
    background-size: 260% 100%;
    -webkit-mask: var(--al-logo) center / contain no-repeat;
            mask: var(--al-logo) center / contain no-repeat;
    animation: al-sweep 3.2s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}

/* Company name */
.al-letter {
    display: inline-block;
    opacity: 0;
    animation: al-letter-in 0.7s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.al-name-shine {
    position: absolute; inset: 0; pointer-events: none;
    color: transparent;
    background: linear-gradient(100deg, transparent 40%, #00A6AC 48%, #9BEFF1 50%, #00A6AC 52%, transparent 60%);
    background-size: 300% 100%;
    -webkit-background-clip: text; background-clip: text;
    animation: al-name-shine 4s ease-in-out 1.6s infinite;
    background-position: 150% 0;
}
.al-divider { animation: al-divider-in 0.9s cubic-bezier(0.22, 1, 0.36, 1) 1.2s both; }

/* Progress bar */
.al-bar {
    position: absolute; top: 0; bottom: 0; width: 40%; border-radius: inherit;
    background: linear-gradient(90deg, transparent, #00848A 40%, #00C2C9 60%, transparent);
    box-shadow: 0 0 14px rgba(0,166,172,0.5);
    animation: al-slide 1.8s cubic-bezier(0.65, 0, 0.35, 1) infinite;
}

/* Status text */
.al-msg { animation: al-msg-in 0.6s cubic-bezier(0.22, 1, 0.36, 1) both; }
.al-dot {
    width: 3px; height: 3px; margin-left: 3px; border-radius: 9999px;
    background: #00A6AC; animation: al-dot 1.2s ease-in-out infinite;
}

@keyframes al-enter      { from { opacity: 0; transform: translateY(8px) scale(0.98); } to { opacity: 1; transform: none; } }
@keyframes al-drift-1    { to { transform: translate(80px, 60px) scale(1.08); } }
@keyframes al-drift-2    { to { transform: translate(-70px, -50px) scale(1.05); } }
@keyframes al-breathe    { 0%,100% { opacity: 0.6; transform: scale(0.96); } 50% { opacity: 1; transform: scale(1.04); } }
@keyframes al-float      { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
@keyframes al-sweep      { 0% { background-position: 130% 0; } 60%,100% { background-position: -30% 0; } }
@keyframes al-letter-in  { from { opacity: 0; transform: translateY(10px); filter: blur(6px); } to { opacity: 1; transform: none; filter: none; } }
@keyframes al-name-shine { 0% { background-position: 150% 0; } 55%,100% { background-position: -50% 0; } }
@keyframes al-divider-in { from { opacity: 0; transform: scaleX(0.3); } to { opacity: 1; transform: none; } }
@keyframes al-slide      { 0% { transform: translateX(-110%); } 100% { transform: translateX(260%); } }
@keyframes al-msg-in     { from { opacity: 0; transform: translateY(6px); filter: blur(4px); } to { opacity: 1; transform: none; filter: none; } }
@keyframes al-dot        { 0%,100% { opacity: 0.2; transform: translateY(0); } 50% { opacity: 1; transform: translateY(-2px); } }

@media (prefers-reduced-motion: reduce) {
    .al-orb, .al-halo, .al-logo-wrap, .al-sheen, .al-dot, .al-name-shine { animation: none !important; }
    .al-letter, .al-divider { animation: none !important; opacity: 1; }
    .al-bar { animation-duration: 3.5s; }
    .al-msg { animation: none; }
}
`;
