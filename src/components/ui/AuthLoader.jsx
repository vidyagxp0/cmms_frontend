import { useEffect, useState } from "react";
import { AUTH_LOADER_STYLES as styles, LOADER_COMPANY_NAME, LOADER_LOGO_SRC } from "./authLoaderTheme";

const LOGO_SRC = LOADER_LOGO_SRC;
const COMPANY_NAME = LOADER_COMPANY_NAME;

const MESSAGES = ["Verifying access", "Preparing your workspace"];

const AuthLoader = () => {
    const [index, setIndex] = useState(0);

    useEffect(() => {
        const id = setInterval(
            () => setIndex((i) => (i + 1) % MESSAGES.length),
            2400
        );
        return () => clearInterval(id);
    }, []);

    const letters = COMPANY_NAME.split("");

    return (
        <div
            role="status"
            aria-live="polite"
            aria-label={`Loading ${COMPANY_NAME} workspace`}
            className="al-root fixed inset-0 z-[9999] flex items-center justify-center overflow-hidden bg-[#FCFBF9]"
            style={{ "--al-logo": `url(${LOGO_SRC})` }}
        >
            <style>{styles}</style>

            {/* Ambient background */}
            <div className="al-orb al-orb-1" aria-hidden="true" />
            <div className="al-orb al-orb-2" aria-hidden="true" />
            <div className="al-grid absolute inset-0" aria-hidden="true" />

            <div className="al-content relative flex flex-col items-center">
                {/* Logo with halo + light sweep */}
                <div className="relative mb-7">
                    <div className="al-halo" aria-hidden="true" />
                    <div className="al-logo-wrap relative">
                        <img
                            src={LOGO_SRC}
                            alt={COMPANY_NAME}
                            className="relative h-16 w-auto object-contain"
                            draggable={false}
                        />
                        <span className="al-sheen" aria-hidden="true" />
                    </div>
                </div>

                {/* Company name: letter reveal + shimmer */}
                <div className="relative mb-2">
                    <h1 className="al-name relative whitespace-nowrap text-[17px] font-semibold uppercase tracking-[0.32em] text-[#00666B]">
                        <span className="sr-only">{COMPANY_NAME}</span>
                        <span aria-hidden="true">
                            {letters.map((ch, i) => (
                                <span
                                    key={i}
                                    className="al-letter"
                                    style={{ animationDelay: `${0.35 + i * 0.045}s` }}
                                >
                                    {ch === " " ? " " : ch}
                                </span>
                            ))}
                        </span>
                        {/* Shimmer overlay, same text */}
                        <span className="al-name-shine" aria-hidden="true">
                            {COMPANY_NAME}
                        </span>
                    </h1>
                </div>

                {/* Hairline divider */}
                <div className="al-divider mb-8 flex items-center gap-2" aria-hidden="true">
                    <span className="h-px w-10 bg-gradient-to-r from-transparent to-[#00A6AC]/60" />
                    <span className="h-1 w-1 rotate-45 bg-[#00A6AC]" />
                    <span className="h-px w-10 bg-gradient-to-l from-transparent to-[#00A6AC]/60" />
                </div>

                {/* Progress track */}
                <div className="relative h-[2px] w-44 overflow-hidden rounded-full bg-slate-200/70">
                    <div className="al-bar" />
                </div>

                {/* Rotating status */}
                <div className="relative mt-5 flex h-4 w-72 items-center justify-center">
                    <p
                        key={index}
                        className="al-msg flex items-center text-[11px] font-medium uppercase tracking-[0.24em] text-slate-500"
                    >
                        {MESSAGES[index]}
                        <span className="ml-1 inline-flex items-center">
                            <span className="al-dot" />
                            <span className="al-dot" style={{ animationDelay: "0.15s" }} />
                            <span className="al-dot" style={{ animationDelay: "0.3s" }} />
                        </span>
                    </p>
                </div>
            </div>
        </div>
    );
};

export default AuthLoader;