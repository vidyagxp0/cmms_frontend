import { lazyPage } from "./lazyPage";

/**
 * Top-level route chunks. Split by area: a logged-in user never downloads the
 * login animation code, and an admin never downloads the user-module pages
 * (and vice versa).
 *
 * preloadWorkspace() starts downloading a workspace's code before it is
 * rendered, so it is ready (or nearly) by the time authentication completes.
 * Preloading only fetches code; it never renders protected UI. Route guards
 * (ProtectedRoute) still decide what is shown.
 */
export const AdminWorkspace = lazyPage(() => import("./AdminRoutes"), { prefetch: false });
export const UserWorkspace = lazyPage(() => import("./UserRoutes"), { prefetch: false });
export const LoginPage = lazyPage(() => import("../pages/auth/Login/Login"), { prefetch: false });
export const NotFoundPage = lazyPage(() => import("../pages/NotFound/NotFound"), { prefetch: false });

// Landing pages after login (Login.jsx navigates here).
export const LANDING_ROUTE = { Admin: "/admin/dashboard", User: "/user/engineering-dashboard" };
const loadLanding = {
    Admin: () => import("../pages/admin/AdminDashboard/Dashboard"),
    User: () => import("../pages/user/Engineering/EngineeringDashboard"),
};

const ignore = () => undefined;

/**
 * @param {"Admin"|"User"} authType
 * @param {{ landing?: boolean }} options  also fetch the landing dashboard
 * @returns {Promise<void>} resolves when the code is loaded (never rejects;
 *   a failed preload simply loads on demand, with normal error recovery).
 */
export const preloadWorkspace = (authType, { landing = false } = {}) => {
    const workspace = authType === "Admin" ? AdminWorkspace : authType === "User" ? UserWorkspace : null;
    if (!workspace) return Promise.resolve();
    const jobs = [workspace.preload()];
    if (landing) jobs.push(loadLanding[authType]());
    return Promise.all(jobs).then(ignore, ignore);
};
