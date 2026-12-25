import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import SymbolicInput, { isNumericInput } from "./SymbolicInput";

// Regression: emitting onChange from an effect raced the prop-sync effect and
// caused "Maximum update depth exceeded" after form.setFieldsValue (save/reload).

describe("SymbolicInput", () => {
    it("does not emit onChange on mount", () => {
        const onChange = vi.fn();
        render(<SymbolicInput value="5 Bar" onChange={onChange} />);
        expect(onChange).not.toHaveBeenCalled();
    });

    it("does not echo an externally changed value back to the form", () => {
        const onChange = vi.fn();
        const { rerender } = render(<SymbolicInput value="5 Bar" onChange={onChange} />);

        // Parent replaces the value (e.g. reload after save) — twice, quickly.
        rerender(<SymbolicInput value="7 psi" onChange={onChange} />);
        rerender(<SymbolicInput value="9" onChange={onChange} />);

        expect(onChange).not.toHaveBeenCalled();
        expect(screen.getByRole("textbox").value).toBe("9");
    });

    it("emits the combined value when the user types", () => {
        const onChange = vi.fn();
        render(<SymbolicInput value="5 Bar" onChange={onChange} />);

        fireEvent.change(screen.getByRole("textbox"), { target: { value: "12" } });

        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange).toHaveBeenLastCalledWith("12 Bar");
    });

    it("emits the raw value when the symbol is off", () => {
        const onChange = vi.fn();
        render(<SymbolicInput value="" onChange={onChange} />);

        fireEvent.change(screen.getByRole("textbox"), { target: { value: "0.01" } });
        expect(onChange).toHaveBeenLastCalledWith("0.01");
    });
});

describe("isNumericInput (number-only reading fields)", () => {
    it("accepts numbers, including partial input while typing", () => {
        ["", "-", "+", "12", "12.", "-0.5", ".5", "10.25"].forEach((v) =>
            expect(isNumericInput(v)).toBe(true));
    });
    it("rejects text and malformed numbers", () => {
        ["abc", "12a", "1.2.3", "1-2", "44:12", "1e5", " 5"].forEach((v) =>
            expect(isNumericInput(v)).toBe(false));
    });
    it("allows ':' and '.' separators for time units", () => {
        ["44:12", "44:", "01:02:03.50", "-10.30"].forEach((v) =>
            expect(isNumericInput(v, "min:sec")).toBe(true));
        ["44:ab", "::", "a1:2"].forEach((v) =>
            expect(isNumericInput(v, "Hr:min")).toBe(false));
    });
    it("ignores non-numeric typing when numericOnly is set", () => {
        const onChange = vi.fn();
        render(<SymbolicInput value="" fixedUnit="°C" numericOnly onChange={onChange} />);
        const box = screen.getByRole("textbox");
        fireEvent.change(box, { target: { value: "abc" } });
        expect(onChange).not.toHaveBeenCalled();
        fireEvent.change(box, { target: { value: "25.5" } });
        expect(onChange).toHaveBeenLastCalledWith("25.5 °C");
    });
});
