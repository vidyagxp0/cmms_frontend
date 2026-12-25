import React, { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { Eye, EyeOff, User, LockKeyhole, ArrowRight, ShieldCheck } from "lucide-react";

import { getProfile, login } from "../../../services/authApi";
import { LANDING_ROUTE, preloadWorkspace } from "../../../routes/workspaces";
import { useNavigate } from "react-router-dom";
import { toast } from "../../../components/common/Toast/toast";

import EquipmentScene from "./components/EquipmentScene";
import { useAuthStore } from "../../../store/authStore";
import { announceLogin } from "../../../services/sessionSync";

/* =========================================================
   GOOGLE FONTS
========================================================= */

const FONT_LINKS = [
  "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Inter:wght@400;500;600&display=swap",
];

function useGoogleFonts() {
  useEffect(() => {
    FONT_LINKS.forEach((href) => {
      if (![...document.styleSheets].some((sheet) => sheet.href === href)) {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = href;
        document.head.appendChild(link);
      }
    });
  }, []);
}

/* =========================================================
   WORKSPACE PRELOAD
   The workspace code (layout + landing dashboard) is downloaded while the
   user types, and again on submit, so the dashboard can appear as soon as
   authentication succeeds. Only code is fetched; nothing protected renders
   before the route guards run. The last workspace type is remembered (not
   sensitive) to pick which code to preload.
========================================================= */

const LAST_WORKSPACE_KEY = "cmms_last_workspace";
const NAVIGATION_WAIT_CAP_MS = 8000;

const rememberedWorkspace = () => {
  try {
    return localStorage.getItem(LAST_WORKSPACE_KEY) === "Admin" ? "Admin" : "User";
  } catch {
    return "User";
  }
};

const canPreloadInBackground = () => {
  const conn = typeof navigator !== "undefined" ? navigator.connection : undefined;
  if (!conn) return true;
  return !conn.saveData && conn.effectiveType !== "2g" && conn.effectiveType !== "slow-2g";
};

const Login = () => {
  const [loginErrors, setLoginErrors] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [focusField, setFocusField] = useState(null);
  const [loading, setLoading] = useState(false);
  // "auth": waiting for the login API; "workspace": authenticated, opening the dashboard.
  const [phase, setPhase] = useState("auth");
  const submittingRef = useRef(false);
  const loginSucceededRef = useRef(false);

  const setUser = useAuthStore((state) => state.setUser);

  useGoogleFonts();

  const navigate = useNavigate();

  // Preload the likely workspace while the user is typing.
  useEffect(() => {
    if (!canPreloadInBackground()) return undefined;
    const run = () => preloadWorkspace(rememberedWorkspace(), { landing: true });
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(run, { timeout: 3000 });
      return () => window.cancelIdleCallback?.(id);
    }
    const timer = setTimeout(run, 1500);
    return () => clearTimeout(timer);
  }, []);

  // The success toast is shown when the workspace has actually replaced the
  // login screen (this component unmounting after a successful login), so it
  // never appears over a login page that is still visible.
  useEffect(
    () => () => {
      if (loginSucceededRef.current) toast.success("Login successful");
    },
    []
  );

  /* =========================================================
     LOGIN FUNCTIONALITY
     AUTHENTICATES WITH USERNAME + PASSWORD
  ========================================================= */

  const handleLogin = async (event) => {
    event.preventDefault();

    // Ignore repeated submits (double click / Enter) while one is running.
    if (submittingRef.current) return;
    submittingRef.current = true;

    const formData = new FormData(event.currentTarget);

    const payload = {
      username: formData.get("username"),
      password: formData.get("password"),
    };

    setLoginErrors(false);
    setPhase("auth");
    setLoading(true);

    // Start (or continue) downloading the likely workspace in parallel with
    // the login request.
    preloadWorkspace(rememberedWorkspace(), { landing: true });

    try {
      const response = await login(payload);

      // STOP HERE if backend did not authenticate
      if (response.status !== 200 || !response.data?.data?.token) {
        setLoginErrors(true);
        setLoading(false);
        submittingRef.current = false;
        return;
      }

      const { user: apiUser, token } = response.data.data;

      const user = {
        id: apiUser.id,
        name: apiUser.name,
        username: apiUser.username,
        roleType: apiUser.role_type,
        roles: apiUser.roles || [],
        permissions: apiUser.permissions || [],
      };

      const isAdmin = apiUser.role_type === "Admin";

      if (isAdmin) {
        sessionStorage.setItem("admin_token", token);
        sessionStorage.removeItem("user_token");
      } else {
        sessionStorage.setItem("user_token", token);
        sessionStorage.removeItem("admin_token");
      }

      sessionStorage.setItem("auth_type", apiUser.role_type);

      setUser(user);
      // Log out any other tab of this browser that is signed in as a
      // different account (one account per browser).
      announceLogin(user);
      // 🔔 Reset notification alert modal so it shows on first dashboard load this session
        try {
          sessionStorage.removeItem("vgxp_notification_modal_shown");
        } catch (_) {
          /* ignore */
        }

      const workspace = isAdmin ? "Admin" : "User";
      try {
        localStorage.setItem(LAST_WORKSPACE_KEY, workspace);
      } catch {
        /* ignore */
      }

      // Authenticated: keep the button busy ("Opening workspace…") until the
      // workspace code is ready, then switch screens in one step. Capped so a
      // slow network never holds the user here; the route then finishes
      // loading with its normal loading state.
      setPhase("workspace");
      await Promise.race([
        preloadWorkspace(workspace, { landing: true }),
        new Promise((resolve) => setTimeout(resolve, NAVIGATION_WAIT_CAP_MS)),
      ]);

      // Warm the shared profile cache with the same request the first record
      // page would make, after the dashboard has had time to load, so opening
      // a record does not wait for it. (The login payload is not used to fill
      // this cache: pages such as My Profile read fields it may not contain.)
      setTimeout(() => {
        // Only for the session that just logged in (skip after a quick logout).
        if (sessionStorage.getItem(isAdmin ? "admin_token" : "user_token") === token) {
          getProfile().catch(() => {});
        }
      }, 3000);

      loginSucceededRef.current = true;
      navigate(LANDING_ROUTE[workspace], { replace: true });
      // Leave `loading` on: this screen is about to be replaced.
    } catch (error) {
      setLoginErrors(true);
      toast.error(error.response?.data?.message || "Invalid username or password");
      setLoading(false);
      submittingRef.current = false;
    }
  };

  return (
      <div
        className="fixed inset-0 h-[100dvh] w-full overflow-hidden bg-[#e9e6dc]"
        style={{ fontFamily: "'Inter', system-ui, sans-serif" }}
      >
      {/* =====================================================
          PAGE BACKGROUND GRID
      ===================================================== */}

      <div
        className="pointer-events-none absolute inset-0 z-0 opacity-[0.12]"
        style={{
          backgroundImage: `
            linear-gradient(rgba(74, 83, 86, 0.18) 1px, transparent 1px),
            linear-gradient(90deg, rgba(74, 83, 86, 0.18) 1px, transparent 1px)
          `,
          backgroundSize: "46px 46px",
        }}
      />

      {/* =====================================================
          SOFT PAGE DEPTH
      ===================================================== */}

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/35 via-transparent to-[#d8d4c9]/45" />

      {/* =====================================================
          MAIN LAYOUT
      ===================================================== */}

      <div className="relative z-10 flex h-full min-h-0 w-full flex-col overflow-hidden lg:flex-row">
        {/* =====================================================
            LEFT SIDE
        ===================================================== */}

        <EquipmentScene />

        {/* =====================================================
            RIGHT SIDE - LOGIN AREA
        ===================================================== */}

        <div className="relative flex h-full min-h-0 w-full items-center justify-center overflow-hidden px-4 py-3 sm:px-6 lg:w-[46%] lg:px-8">
          {/* =================================================
              MOBILE-ONLY BACKGROUND PHOTO
              (desktop keeps the plain bg color; EquipmentScene
              carries the photo there instead)
          ================================================= */}

          <div
            className="absolute inset-0 z-0 lg:hidden"
            style={{
              backgroundImage:
                "linear-gradient(180deg, rgba(11,23,33,0.80) 0%, rgba(20,38,51,0.55) 45%, rgba(13,28,37,0.90) 100%), url('/cmms_bg.jpg')",
              backgroundSize: "cover",
              backgroundPosition: "center",
              backgroundRepeat: "no-repeat",
              backgroundColor: "#142533",
            }}
          />

          {/* =================================================
              SOFT BACKGROUND SHAPES
          ================================================= */}

          <div className="pointer-events-none absolute -right-32 -top-32 h-[360px] w-[360px] rounded-full bg-white/30 blur-[110px]" />

          <div className="pointer-events-none absolute -bottom-40 -left-40 h-[360px] w-[360px] rounded-full bg-[#d5d1c5]/35 blur-[110px]" />

          {/* =================================================
              LOGIN CARD
          ================================================= */}

          <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: 0.7,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="relative z-20 w-full max-w-[470px] shrink-0 overflow-hidden rounded-[28px] border border-[#d8dde0] bg-white/95 shadow-[0_24px_65px_rgba(32,45,52,0.12)] backdrop-blur-xl [@media(max-height:650px)]:scale-90 [@media(max-height:550px)]:scale-75"
        >
            {/* =================================================
                CARD TOP BRAND AREA
            ================================================= */}

            <div className="relative flex flex-wrap items-start justify-between gap-3 px-5 pb-2 pt-5 sm:px-7 sm:pt-6">
              {/* TOP LEFT - SHILPA */}

              <div className="flex min-h-[56px] items-center sm:min-h-[68px]">
                <img
                  src="/shilpaimage.png"
                  alt="Shilpa"
                  className="h-auto w-[78px] object-contain sm:w-[100px] lg:w-[108px]"
                  draggable="false"
                />
              </div>

              {/* TOP RIGHT - VIDYAGXP */}

              <div className="flex min-h-[56px] items-center justify-end sm:min-h-[68px]">
                <img
                  src="/vidyagxp_logo.png"
                  alt="VidyaGxP"
                  className="h-auto w-[108px] object-contain sm:w-[140px] lg:w-[150px]"
                  draggable="false"
                />
              </div>
            </div>

            {/* =================================================
                SUBTLE HEADER DIVIDER
            ================================================= */}

            <div className="mx-5 h-px bg-gradient-to-r from-transparent via-[#dde2e2] to-transparent sm:mx-7" />

            {/* =================================================
                LOGIN CONTENT
            ================================================= */}

            <div className="px-5 pb-6 pt-6 sm:px-7 sm:pb-7 sm:pt-6">
              {/* =================================================
                  LOGIN HEADER
              ================================================= */}

              <div className="mb-6 text-center">
                <div className="mb-3 inline-flex items-center rounded-full border border-[#d9e1e2] bg-[#f5f7f6] px-3 py-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#71959a]" />

                  <span className="ml-2 text-[9px] font-bold uppercase tracking-[0.18em] text-[#6d7d80]">
                    Maintenance Workspace
                  </span>
                </div>

                <h2
                  className="text-[24px] font-extrabold leading-tight tracking-[-1px] text-[#132735] sm:text-[28px] lg:text-[30px]"
                  style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                >
                  Sign in to CMMS
                </h2>

                <p className="mx-auto mt-2 max-w-[350px] text-[13px] leading-5 text-[#7a8589]">
                  Enter your credentials to continue.
                </p>
              </div>

              {/* =================================================
                  LOGIN FORM
              ================================================= */}

              <form onSubmit={handleLogin} className="space-y-3.5">
                {/* =================================================
                    USERNAME
                ================================================= */}

                <div>
                  <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.09em] text-[#59676c]">
                    Username
                  </label>

                  <div
                    className={`group flex h-[52px] items-center rounded-[14px] border bg-[#f7f8f7] transition-all duration-200 ${
                      focusField === "username"
                        ? "border-[#8daeb2] bg-white shadow-[0_0_0_4px_rgba(141,174,178,0.10)]"
                        : "border-[#dde1df] hover:border-[#c8cfcc] hover:bg-white"
                    }`}
                  >
                    <User
                      className={`ml-4 h-[17px] w-[17px] shrink-0 transition-colors duration-200 ${
                        focusField === "username" ? "text-[#668e93]" : "text-[#9ba5a8]"
                      }`}
                    />

                    <input
                      type="text"
                      name="username"
                      required
                      autoComplete="username"
                      placeholder="Enter your username"
                      onFocus={() => setFocusField("username")}
                      onBlur={() => setFocusField(null)}
                      className="h-full w-full min-w-0 bg-transparent px-3 text-[16px] font-medium text-[#26363e] outline-none placeholder:text-[#a6adb0] sm:text-[14px]"
                    />
                  </div>
                </div>

                {/* =================================================
                    PASSWORD
                ================================================= */}

                <div>
                  <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.09em] text-[#59676c]">
                    Password
                  </label>

                  <div
                    className={`group flex h-[52px] items-center rounded-[14px] border bg-[#f7f8f7] transition-all duration-200 ${
                      focusField === "password"
                        ? "border-[#8daeb2] bg-white shadow-[0_0_0_4px_rgba(141,174,178,0.10)]"
                        : "border-[#dde1df] hover:border-[#c8cfcc] hover:bg-white"
                    }`}
                  >
                    <LockKeyhole
                      className={`ml-4 h-[17px] w-[17px] shrink-0 transition-colors duration-200 ${
                        focusField === "password" ? "text-[#668e93]" : "text-[#9ba5a8]"
                      }`}
                    />

                    <input
                      type={showPassword ? "text" : "password"}
                      name="password"
                      required
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      onFocus={() => setFocusField("password")}
                      onBlur={() => setFocusField(null)}
                      className="h-full w-full min-w-0 bg-transparent px-3 text-[16px] font-medium text-[#26363e] outline-none placeholder:text-[#a6adb0] sm:text-[14px]"
                    />

                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.9 }}
                      onClick={() => setShowPassword(!showPassword)}
                      className="mr-2.5 shrink-0 rounded-xl p-2 text-[#98a2a5] transition-all hover:bg-[#eef1ef] hover:text-[#526267]"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? (
                        <EyeOff className="h-[17px] w-[17px]" />
                      ) : (
                        <Eye className="h-[17px] w-[17px]" />
                      )}
                    </motion.button>
                  </div>
                </div>

                {/* =================================================
                    LOGIN ERROR
                ================================================= */}

                {loginErrors && (
                  <div className="rounded-xl border border-red-100 bg-red-50 px-3.5 py-2.5">
                    <p className="text-[11px] font-medium text-red-500">
                      Invalid username or password
                    </p>
                  </div>
                )}

                {/* =================================================
                    OPTIONS
                ================================================= */}

                <div className="flex flex-wrap items-center justify-between gap-y-2 pt-0.5">
                  {/* Remember Me */}

                  {/* <label className="group flex cursor-pointer items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(e) => setRemember(e.target.checked)}
                      className="sr-only"
                    />

                    <motion.span
                      animate={{ scale: remember ? 1 : 0.96 }}
                      className={`
                        flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md border transition-all duration-200
                        ${
                          remember
                            ? "border-[#78999d] bg-[#78999d]"
                            : "border-[#cdd3d1] bg-white group-hover:border-[#aab4b1]"
                        }
                      `}
                    >
                      {remember && (
                        <svg viewBox="0 0 20 20" fill="none" className="h-3.5 w-3.5 text-white">
                          <path
                            d="M5 10.5L8.5 14L15.5 6.5"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      )}
                    </motion.span>

                    <span className="text-[12px] font-medium text-[#737f82]">
                      Remember me
                    </span>
                  </label> */}

                  {/* Secure Login */}

                  <div className="flex w-full items-center justify-end gap-1.5 text-[10px] font-semibold uppercase tracking-[0.05em] text-[#9aa3a4]">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#76969a]" />
                    <span>Secure login</span>
                  </div>
                </div>

                {/* =================================================
                    LOGIN BUTTON
                ================================================= */}

                <motion.button
                  whileHover={!loading ? { scale: 1.01, y: -1 } : {}}
                  whileTap={!loading ? { scale: 0.985 } : {}}
                  disabled={loading}
                  type="submit"
                  className="group relative mt-1.5 flex h-[54px] w-full items-center justify-center overflow-hidden rounded-[14px] bg-[#143344] text-[14px] font-bold text-white shadow-[0_10px_24px_rgba(20,51,68,0.16)] transition-all duration-300 hover:bg-[#193d51] hover:shadow-[0_14px_28px_rgba(20,51,68,0.20)] disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {/* Button highlight */}

                  <span className="absolute inset-x-0 top-0 h-px bg-white/20" />

                  <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/[0.08] to-transparent transition-transform duration-700 group-hover:translate-x-full" />

                  {loading ? (
                    <div className="relative flex items-center gap-3">
                      <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/25 border-t-white" />
                      <span>{phase === "workspace" ? "Opening workspace..." : "Log in..."}</span>
                    </div>
                  ) : (
                    <div className="relative flex items-center gap-2">
                      <span>Log In</span>
                      <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
                    </div>
                  )}
                </motion.button>
              </form>

              {/* =================================================
                  CARD FOOTER
              ================================================= */}

              <div className="mt-5 flex items-center justify-center gap-2">
                <div className="h-px w-5 bg-[#e1e5e3]" />
                <span className="text-[9px] font-medium uppercase tracking-[0.18em] text-[#a2aaab]">
                  Maintenance Intelligence
                </span>
                <div className="h-px w-5 bg-[#e1e5e3]" />
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
};

export default Login;