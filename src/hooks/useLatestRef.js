import { useLayoutEffect, useRef } from "react";

/**
 * Returns a ref that always holds the latest `value`.
 *
 * Lets a callback stay referentially stable (empty useCallback deps) while
 * still reading the newest props/state when it runs. Used by the planner
 * grids so memoised rows/cells don't re-render on every parent render.
 *
 * The ref is updated in a layout effect, i.e. synchronously after each
 * commit and before the browser handles any further user input.
 */
export const useLatestRef = (value) => {
    const ref = useRef(value);
    useLayoutEffect(() => {
        ref.current = value;
    });
    return ref;
};

export default useLatestRef;
