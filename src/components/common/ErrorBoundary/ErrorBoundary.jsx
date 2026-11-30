import { Component } from "react";
import { AlertTriangle, RotateCcw, Home } from "lucide-react";

/**
 * Catches render / lifecycle errors so a single broken component never
 * blanks the whole application (React unmounts the entire tree on an
 * uncaught render error).
 *
 * Two variants:
 *  - variant="page" (default): used around each routed page inside a layout.
 *    Header / navigation stay usable; only the page area shows the fallback.
 *    Pass `resetKey` (e.g. the current pathname) so navigating to another
 *    page automatically clears the error.
 *  - variant="app": last-resort boundary around the whole app.
 *
 * Note: error boundaries do not catch errors in event handlers or async
 * code (API calls) — those are already handled with try/catch + toasts.
 */
const isChunkLoadError = (error) => {
    const msg = String(error?.message || "");
    return (
        error?.name === "ChunkLoadError" ||
        /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk .* failed/i.test(msg)
    );
};

class ErrorBoundary extends Component {
    constructor(props) {
        super(props);
        this.state = { error: null };
    }

    static getDerivedStateFromError(error) {
        return { error };
    }

    componentDidCatch(error, info) {
        console.error("[ErrorBoundary] Uncaught render error:", error, info?.componentStack);
    }

    componentDidUpdate(prevProps) {
        // Navigating away (new resetKey) clears a previous page error.
        if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
            this.setState({ error: null });
        }
    }

    handleRetry = () => {
        this.setState({ error: null });
    };

    handleReload = () => {
        window.location.reload();
    };

    handleHome = () => {
        const authType = (() => {
            try { return sessionStorage.getItem("auth_type"); } catch { return null; }
        })();
        window.location.assign(authType === "Admin" ? "/admin" : authType === "User" ? "/user" : "/login");
    };

    render() {
        const { error } = this.state;
        if (!error) return this.props.children;

        const { variant = "page" } = this.props;
        const chunkError = isChunkLoadError(error);
        const isApp = variant === "app";

        const title = chunkError ? "A new version is available" : "Something went wrong";
        const message = chunkError
            ? "This screen could not be loaded, usually because the application was just updated. Reload to get the latest version."
            : isApp
                ? "The application hit an unexpected error. Your saved data is safe. Please reload the page."
                : "This section hit an unexpected error. Your saved data is safe. You can try again, or use the navigation to open another page.";

        return (
            <div
                role="alert"
                className={`flex w-full items-center justify-center px-4 ${isApp ? "min-h-screen bg-[#F7F9F8]" : "min-h-[60vh]"}`}
            >
                <div className="w-full max-w-[460px] rounded-2xl border border-[#E3E8E5] bg-white p-6 text-center shadow-[0_10px_30px_rgba(36,50,56,0.08)]">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#F5D9B8] bg-[#FFF7ED] text-[#C2410C]">
                        <AlertTriangle size={22} strokeWidth={1.9} />
                    </div>

                    <h2 className="mt-4 text-[16px] font-bold tracking-[-0.01em] text-[#243238]">{title}</h2>
                    <p className="mt-2 text-[12.5px] leading-5 text-[#65746E]">{message}</p>

                    {import.meta.env.DEV && error?.message && (
                        <pre className="mt-4 max-h-32 overflow-auto rounded-lg bg-[#F7F8F6] p-3 text-left font-mono text-[10.5px] text-[#9F1239]">
                            {String(error.message)}
                        </pre>
                    )}

                    <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                        {!isApp && !chunkError && (
                            <button
                                type="button"
                                onClick={this.handleRetry}
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#2B5577] px-4 text-[12px] font-semibold text-white shadow-sm transition-all hover:bg-[#234766] active:scale-[0.98]"
                            >
                                <RotateCcw size={14} strokeWidth={2} />
                                Try again
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={this.handleReload}
                            className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-[12px] font-semibold transition-all active:scale-[0.98] ${
                                isApp || chunkError
                                    ? "bg-[#2B5577] text-white shadow-sm hover:bg-[#234766]"
                                    : "border border-[#D5DEDA] bg-white text-[#4F5E5D] hover:bg-[#F6F8F7]"
                            }`}
                        >
                            <RotateCcw size={14} strokeWidth={2} />
                            Reload page
                        </button>
                        <button
                            type="button"
                            onClick={this.handleHome}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D5DEDA] bg-white px-4 text-[12px] font-semibold text-[#4F5E5D] transition-all hover:bg-[#F6F8F7] active:scale-[0.98]"
                        >
                            <Home size={14} strokeWidth={2} />
                            Go to home
                        </button>
                    </div>
                </div>
            </div>
        );
    }
}

export default ErrorBoundary;
