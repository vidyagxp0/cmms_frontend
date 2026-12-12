import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App from "./App";
import AuthInitializer from "./components/AuthInitializer";
import { getProfile } from "./services/authApi";
import { LANDING_ROUTE, preloadWorkspace } from "./routes/workspaces";
import "./index.css";

// Returning session (refresh, deep link): start the profile check and the
// workspace code download now, in parallel, instead of one after the other
// after the first render. AuthInitializer awaits the same (shared, cached)
// profile request, and ProtectedRoute still validates before anything
// protected is shown.
(() => {
    try {
        const authType = sessionStorage.getItem("auth_type");
        const token =
            authType === "Admin" ? sessionStorage.getItem("admin_token")
                : authType === "User" ? sessionStorage.getItem("user_token")
                    : null;
        if (!token) return;
        getProfile().catch(() => { /* AuthInitializer handles the failure */ });
        const path = window.location.pathname.replace(/\/+$/, "");
        if (path.startsWith(`/${authType.toLowerCase()}`)) {
            // On the landing dashboard, also fetch its code while the profile
            // request is in flight (the main thread is otherwise idle then).
            preloadWorkspace(authType, { landing: path === LANDING_ROUTE[authType] });
        }
    } catch { /* storage unavailable: normal startup */ }
})();

ReactDOM.createRoot(document.getElementById("root")).render(
    <React.StrictMode>
        <BrowserRouter>
            <AuthInitializer>
                <App />
            </AuthInitializer>
        </BrowserRouter>
    </React.StrictMode>
);