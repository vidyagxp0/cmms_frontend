import { memo, useCallback, useDeferredValue, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Search, X, CornerDownLeft } from "lucide-react";

/**
 * Smooth search box with suggestions for the planner grids.
 *
 * Why it is fast:
 *  - The text you type lives in this component's own state, so typing only
 *    re-renders this small input — never the grid.
 *  - The grid is told about the term (`onSearch`) only after a short pause
 *    (debounced), or immediately on Enter / picking a suggestion / clearing.
 *  - Suggestion matching runs on a deferred copy of the text, so even very
 *    long lists never delay a keystroke.
 *
 * Props
 *  - onSearch(term)    committed search term (raw text; caller normalises)
 *  - suggestions       [{ key, primary, secondary }] — e.g. name + ID
 *  - placeholder, ariaLabel, disabled
 *  - delay             debounce in ms (default 200)
 *  - maxSuggestions    default 8
 */

const normalise = (s) => String(s ?? "").trim().toLowerCase();

/* Bold the matched part of a label. */
const Highlight = ({ text, query }) => {
    const value = String(text ?? "");
    const q = normalise(query);
    if (!q) return value;
    const at = value.toLowerCase().indexOf(q);
    if (at === -1) return value;
    return (
        <>
            {value.slice(0, at)}
            <mark className="rounded-[3px] bg-[#FDECC8] px-0 text-inherit">{value.slice(at, at + q.length)}</mark>
            {value.slice(at + q.length)}
        </>
    );
};

const GridSearch = memo(function GridSearch({
    onSearch,
    suggestions = [],
    placeholder = "Search...",
    ariaLabel = "Search",
    disabled = false,
    delay = 200,
    maxSuggestions = 8,
}) {
    const [text, setText] = useState("");
    const [open, setOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);

    const wrapperRef = useRef(null);
    const listRef = useRef(null);
    const inputRef = useRef(null);
    const [popupPos, setPopupPos] = useState(null);
    const timerRef = useRef(null);
    const lastCommittedRef = useRef("");
    const listId = useId();

    const onSearchRef = useRef(onSearch);
    useEffect(() => {
        onSearchRef.current = onSearch;
    });

    const commit = useCallback((value) => {
        window.clearTimeout(timerRef.current);
        if (value === lastCommittedRef.current) return;
        lastCommittedRef.current = value;
        onSearchRef.current?.(value);
    }, []);

    // Debounced commit while typing.
    const scheduleCommit = useCallback(
        (value) => {
            window.clearTimeout(timerRef.current);
            timerRef.current = window.setTimeout(() => commit(value), delay);
        },
        [commit, delay]
    );

    useEffect(() => () => window.clearTimeout(timerRef.current), []);

    /* ── Suggestions (computed off the critical typing path) ── */
    const deferredText = useDeferredValue(text);

    const matches = useMemo(() => {
        const q = normalise(deferredText);
        if (!q) return [];

        const starts = [];
        const contains = [];
        const seen = new Set();

        for (const item of suggestions) {
            const primary = String(item.primary ?? "");
            const secondary = String(item.secondary ?? "");
            const p = primary.toLowerCase();
            const s = secondary.toLowerCase();

            const pAt = p.indexOf(q);
            const sAt = s.indexOf(q);
            if (pAt === -1 && sAt === -1) continue;

            // Text placed in the box when this suggestion is picked: the field
            // that matched (name preferred), so the filter stays precise.
            const value = pAt !== -1 ? primary : secondary;
            const dedupeKey = `${value.toLowerCase()}::${s}`;
            if (seen.has(dedupeKey)) continue;
            seen.add(dedupeKey);

            const entry = { ...item, value };
            if (pAt === 0 || sAt === 0) starts.push(entry);
            else contains.push(entry);

            if (starts.length >= maxSuggestions) break;
        }

        return starts.concat(contains).slice(0, maxSuggestions);
    }, [deferredText, suggestions, maxSuggestions]);

    /* ── Close on outside click ── */
    useEffect(() => {
        if (!open) return undefined;
        const onDown = (e) => {
            const inBox = wrapperRef.current?.contains(e.target);
            const inList = listRef.current?.contains(e.target);
            if (!inBox && !inList) setOpen(false);
        };
        document.addEventListener("mousedown", onDown);
        return () => document.removeEventListener("mousedown", onDown);
    }, [open]);

    /* ── Handlers ── */
    const handleChange = (e) => {
        const value = e.target.value;
        setText(value);
        setOpen(true);
        setActiveIndex(-1); // new text => new matches, nothing highlighted yet
        scheduleCommit(value);
    };

    const pick = (item) => {
        setText(item.value);
        setOpen(false);
        commit(item.value);
        inputRef.current?.blur();
    };

    const clear = () => {
        setText("");
        setOpen(false);
        commit("");
        inputRef.current?.focus();
    };

    const handleKeyDown = (e) => {
        if (e.key === "ArrowDown") {
            if (!matches.length) return;
            e.preventDefault();
            setOpen(true);
            setActiveIndex((i) => (i + 1) % matches.length);
        } else if (e.key === "ArrowUp") {
            if (!matches.length) return;
            e.preventDefault();
            setOpen(true);
            setActiveIndex((i) => (i <= 0 ? matches.length - 1 : i - 1));
        } else if (e.key === "Enter") {
            e.preventDefault(); // never submit the surrounding form
            if (open && activeIndex >= 0 && matches[activeIndex]) pick(matches[activeIndex]);
            else {
                setOpen(false);
                commit(text);
            }
        } else if (e.key === "Escape") {
            if (open) {
                e.preventDefault();
                setOpen(false);
            } else if (text) {
                e.preventDefault();
                clear();
            }
        }
    };

    const showList = open && !disabled && normalise(text) !== "" && normalise(text) === normalise(deferredText);

    /* The list is portalled to <body> (the grid card clips overflow), so it is
       positioned under the input and follows it on scroll / resize. */
    useLayoutEffect(() => {
        if (!showList) return undefined;
        const place = () => {
            const rect = wrapperRef.current?.getBoundingClientRect();
            if (!rect) return;
            const width = Math.max(rect.width, 260);
            setPopupPos({ top: rect.bottom + 4, left: Math.max(8, rect.right - width), width });
        };
        place();
        window.addEventListener("resize", place);
        window.addEventListener("scroll", place, true);
        return () => {
            window.removeEventListener("resize", place);
            window.removeEventListener("scroll", place, true);
        };
    }, [showList]);

    return (
        <div ref={wrapperRef} className="relative ml-auto w-full max-w-[300px]">
            <div
                className={`flex h-9 w-full items-center gap-2 rounded-lg border bg-white px-3 transition-colors ${
                    disabled
                        ? "cursor-not-allowed border-[#E3E8E5] bg-[#F7F9F8] opacity-60"
                        : "border-[#D5DEDA] hover:border-[#A8B9B2] focus-within:border-[#4E7585]"
                }`}
            >
                <Search size={15} strokeWidth={1.8} className="shrink-0 text-[#899690]" />
                <input
                    ref={inputRef}
                    type="text"
                    value={text}
                    onChange={handleChange}
                    onKeyDown={handleKeyDown}
                    onFocus={() => text && setOpen(true)}
                    placeholder={placeholder}
                    aria-label={ariaLabel}
                    disabled={disabled}
                    autoComplete="off"
                    spellCheck={false}
                    role="combobox"
                    aria-expanded={showList}
                    aria-controls={listId}
                    aria-autocomplete="list"
                    aria-activedescendant={activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
                    className="min-w-0 flex-1 bg-transparent text-[11px] font-medium text-[#263B35] outline-none placeholder:text-[#9AA6A1] disabled:cursor-not-allowed"
                />
                {text && !disabled && (
                    <button
                        type="button"
                        onClick={clear}
                        aria-label="Clear search"
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[#899690] transition-colors hover:bg-[#EEF3F1] hover:text-[#43564F]"
                    >
                        <X size={12} strokeWidth={2.2} />
                    </button>
                )}
            </div>

            {showList && popupPos && createPortal(
                <div
                    ref={listRef}
                    style={{ position: "fixed", top: popupPos.top, left: popupPos.left, width: popupPos.width }}
                    className="z-[1050] overflow-hidden rounded-lg border border-[#D5DEDA] bg-white shadow-[0_10px_28px_rgba(38,53,46,0.14)]"
                >
                    {matches.length === 0 ? (
                        <div className="px-3 py-3 text-center text-[11px] font-medium text-[#899690]">
                            No matching results
                        </div>
                    ) : (
                        <>
                            <ul id={listId} role="listbox" className="max-h-[264px] overflow-y-auto py-1">
                                {matches.map((item, i) => {
                                    const active = i === activeIndex;
                                    return (
                                        <li
                                            key={`${item.key ?? item.value}-${i}`}
                                            id={`${listId}-${i}`}
                                            role="option"
                                            aria-selected={active}
                                            // mousedown (not click) so the input doesn't blur first
                                            onMouseDown={(e) => {
                                                e.preventDefault();
                                                pick(item);
                                            }}
                                            onMouseEnter={() => setActiveIndex(i)}
                                            className={`flex cursor-pointer items-center gap-2 px-3 py-1.5 ${
                                                active ? "bg-[#EAF0F4]" : "hover:bg-[#F3F6F4]"
                                            }`}
                                        >
                                            <Search size={12} strokeWidth={1.8} className="shrink-0 text-[#A8B4AF]" />
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-[11.5px] font-semibold text-[#263B35]" title={item.primary}>
                                                    <Highlight text={item.primary || "—"} query={deferredText} />
                                                </p>
                                                {item.secondary && (
                                                    <p className="truncate font-mono text-[10px] text-[#7B8A84]" title={item.secondary}>
                                                        <Highlight text={item.secondary} query={deferredText} />
                                                    </p>
                                                )}
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                            <div className="flex items-center justify-between border-t border-[#EEF1EF] bg-[#FAFBFA] px-3 py-1.5 text-[9.5px] font-medium text-[#99A49F]">
                                <span>↑ ↓ to navigate</span>
                                <span className="inline-flex items-center gap-1">
                                    <CornerDownLeft size={10} /> to select · Esc to close
                                </span>
                            </div>
                        </>
                    )}
                </div>,
                document.body
            )}
        </div>
    );
});

export default GridSearch;
