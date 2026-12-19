import { useCallback, useEffect, useRef, useState } from "react";
import { useActivityBlocker } from "../../app/update/activityGuard";

/**
 * Warns the user when they try to leave a page with unsaved changes.
 *
 * Handles:
 *   - Browser back button / trackpad swipe-back (popstate) → custom modal
 *   - Refresh / tab-close: no warning (the browser's "Leave site?" dialog is intentionally not used)
 *   - Exposes showModal / setShowModal for the Cancel button
 */
export const useUnsavedChanges = (isDirty) => {
  const [showModal, setShowModal] = useState(false);
  const [leaveConfirmed, setLeaveConfirmed] = useState(false);
  const isDirtyRef = useRef(isDirty);
  const bypassRef = useRef(false);
  const sentinelPushedRef = useRef(false);

  useEffect(() => { isDirtyRef.current = isDirty; }, [isDirty]);

  // While this form is dirty, an app update must not reload the page.
  // Each mounted form holds its own blocker.
  useActivityBlocker(Boolean(isDirty) && !leaveConfirmed, "unsaved-changes");

  // Sentinel history entry for back-button interception
  useEffect(() => {
    if (!isDirty || sentinelPushedRef.current) return;
    window.history.pushState(
      { ...window.history.state, __unsaved_sentinel: true },
      "",
      window.location.href
    );
    sentinelPushedRef.current = true;
  }, [isDirty]);

  // popstate — back button & trackpad swipe-back → our custom modal
  useEffect(() => {
    const handlePopState = () => {
      if (bypassRef.current || !isDirtyRef.current) return;
      window.history.pushState(
        { ...window.history.state, __unsaved_sentinel: true },
        "",
        window.location.href
      );
      setShowModal(true);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const confirmLeave = useCallback(() => {
    bypassRef.current = true;
    sentinelPushedRef.current = false;
    setLeaveConfirmed(true);
    setShowModal(false);
  }, []);

  const cancelLeave = useCallback(() => {
    setShowModal(false);
  }, []);

  return { showModal, setShowModal, confirmLeave, cancelLeave };
};