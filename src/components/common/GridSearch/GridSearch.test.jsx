import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import GridSearch from "./GridSearch";

const SUGGESTIONS = [
    { key: "1", primary: "Pressure Gauge", secondary: "PG-001" },
    { key: "2", primary: "Digital Thermometer", secondary: "TH-104" },
    { key: "3", primary: "Gauge Block Set", secondary: "GB-220" },
    { key: "4", primary: "Pressure Gauge", secondary: "PG-002" },
];

const setup = (props = {}) => {
    const onSearch = vi.fn();
    render(
        <GridSearch
            onSearch={onSearch}
            suggestions={SUGGESTIONS}
            ariaLabel="Search grid"
            delay={200}
            {...props}
        />
    );
    return { onSearch, input: screen.getByRole("combobox", { name: "Search grid" }) };
};

describe("GridSearch", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it("keeps typing instant and only commits the term after a pause", () => {
        const { onSearch, input } = setup();

        fireEvent.change(input, { target: { value: "ga" } });
        fireEvent.change(input, { target: { value: "gau" } });
        expect(input.value).toBe("gau");
        expect(onSearch).not.toHaveBeenCalled();

        act(() => { vi.advanceTimersByTime(200); });
        expect(onSearch).toHaveBeenCalledTimes(1);
        expect(onSearch).toHaveBeenCalledWith("gau");
    });

    it("suggests matching names and IDs, with prefix matches first", () => {
        const { input } = setup();
        fireEvent.change(input, { target: { value: "gauge" } });

        const options = screen.getAllByRole("option");
        // "Gauge Block Set" starts with the query, so it is listed first.
        expect(options[0].textContent).toContain("Gauge Block Set");
        expect(options.map((o) => o.textContent).join("|")).toContain("Pressure Gauge");
        expect(screen.queryByText("Digital Thermometer")).toBeNull();
    });

    it("matches on the ID and fills the box with the matched ID when picked", () => {
        const { onSearch, input } = setup();
        fireEvent.change(input, { target: { value: "th-1" } });

        const option = screen.getByRole("option");
        expect(option.textContent).toContain("Digital Thermometer");
        fireEvent.mouseDown(option);

        expect(input.value).toBe("TH-104");
        expect(onSearch).toHaveBeenLastCalledWith("TH-104");
        expect(screen.queryByRole("listbox")).toBeNull();
    });

    it("supports keyboard selection (ArrowDown + Enter) and commits immediately", () => {
        const { onSearch, input } = setup();
        fireEvent.change(input, { target: { value: "pg-00" } });

        fireEvent.keyDown(input, { key: "ArrowDown" });
        fireEvent.keyDown(input, { key: "Enter" });

        expect(input.value).toBe("PG-001");
        expect(onSearch).toHaveBeenLastCalledWith("PG-001");
    });

    it("Enter without a highlighted suggestion commits the typed text right away", () => {
        const { onSearch, input } = setup();
        fireEvent.change(input, { target: { value: "therm" } });
        fireEvent.keyDown(input, { key: "Enter" });
        expect(onSearch).toHaveBeenCalledWith("therm");
    });

    it("clear button empties the box and resets the grid filter", () => {
        const { onSearch, input } = setup();
        fireEvent.change(input, { target: { value: "gauge" } });
        act(() => { vi.advanceTimersByTime(200); });

        fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
        expect(input.value).toBe("");
        expect(onSearch).toHaveBeenLastCalledWith("");
    });

    it("shows a friendly message when nothing matches", () => {
        const { input } = setup();
        fireEvent.change(input, { target: { value: "zzz" } });
        expect(screen.getByText("No matching results")).toBeTruthy();
    });
});
