import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "../Toast/toast";
import { logout } from "../../../services/authApi";
import { accountKey, onOtherTabLogin } from "../../../services/sessionSync";
import { useAuthStore } from "../../../store/authStore";

/**
 * Only one account may be signed in per browser. When another tab logs in
 * as a different account, this tab ends its own session and returns to the
 * login page. A second tab signed in as the same account is left alone, so a
 * user can still work in several tabs.
 */
function SingleSessionGuard() {
    const navigate = useNavigate();
    const loggingOutRef = useRef(false);

    useEffect(
        () =>
            onOtherTabLogin(async (message) => {
                const { user, clearAuth } = useAuthStore.getState();
                const current = accountKey(user);

                // Not signed in here, or same account: nothing to do.
                if (!current || current === message.account) return;
                if (loggingOutRef.current) return;
                loggingOutRef.current = true;

                try {
                    // Ends this tab's token on the server (still sent with
                    // this tab's own token, which is in its sessionStorage).
                    await logout();
                } catch {
                    /* ignore - the session is still cleared locally */
                }

                clearAuth();
                toast.warning(
                    "You have been logged out because another user signed in on this browser."
                );
                navigate("/login", { replace: true });
                loggingOutRef.current = false;
            }),
        [navigate]
    );

    return null;
}

export default SingleSessionGuard;
