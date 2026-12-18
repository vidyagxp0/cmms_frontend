import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { useState } from "react";

// Count renders of the per-cell symbolic input (real component is rendered).
const renders = vi.hoisted(() => ({ symbolic: 0 }));
vi.mock("../SymbolicInput/SymbolicInput", async (importOriginal) => {
    const actual = await importOriginal();
    const Real = actual.default;
    const Counting = (props) => {
        // Test-only render counter (intentional mutation of a module-level object).
        // eslint-disable-next-line react-hooks/immutability
        renders.symbolic += 1;
        return <Real {...props} />;
    };
    return { ...actual, default: Counting };
});

import UserDynamicGrid from "./UserDynamicGrid";
import { CALIBRATED_BY_COLUMNS } from "../../../pages/user/CalibrationPlanner/calibrationColumn";
import { CALIBRATED_BY_COLUMNS as UN_COLUMNS } from "../../../pages/user/UnPlannedCalibration/UncalibrationColumn";

const rowsOf = (n, unit = "°C") =>
    Array.from({ length: n }, (_, i) => ({
        _rowId: `r${i}`,
        masterInstrumentReadings: `${10 + i} ${unit}`.trim(),
        unitUnderCalibrationReading: `${10 + i}.5 ${unit}`.trim(),
    }));

/** Controlled host like the calibration panels: grid value lives in parent state. */
function Host({ initial, columns = CALIBRATED_BY_COLUMNS, onRows, ...props }) {
    const [rows, setRows] = useState(initial);
    return (
        <MemoryRouter>
            <UserDynamicGrid
                columns={columns}
                value={rows}
                onChange={(next) => { onRows?.(next); setRows(next); }}
                rowKey="_rowId"
                checkPermission={false}
                {...props}
            />
        </MemoryRouter>
    );
}

const masterInputs = () => screen.getAllByPlaceholderText("Enter Master Instrument Readings");

describe("UserDynamicGrid — payload and calculation regression", () => {
    it("editing one reading emits the full rows with that row's error recomputed", () => {
        const onRows = vi.fn();
        const initial = rowsOf(3);
        render(<Host initial={initial} onRows={onRows} />);
        onRows.mockClear();

        fireEvent.change(masterInputs()[0], { target: { value: "12" } });

        const last = onRows.mock.calls.at(-1)[0];
        expect(last).toHaveLength(3);
        expect(last[0]).toMatchObject({
            _rowId: "r0",
            masterInstrumentReadings: "12 °C",
            unitUnderCalibrationReading: "10.5 °C",
            errorIn: "-1.5 °C",
            errorIn1: "",
            errorIn2: "",
        });
        // Other rows: values unchanged.
        expect(last[1]).toMatchObject({ masterInstrumentReadings: "11 °C", unitUnderCalibrationReading: "11.5 °C", errorIn: "0.5 °C" });
        expect(last[2]).toMatchObject({ masterInstrumentReadings: "12 °C", unitUnderCalibrationReading: "12.5 °C", errorIn: "0.5 °C" });
        expect(screen.getByDisplayValue("-1.5 °C")).toBeTruthy();
    });

    it("computes the error for min:sec readings", () => {
        const onRows = vi.fn();
        render(<Host initial={[
            { _rowId: "a", masterInstrumentReadings: "33:42 min:sec", unitUnderCalibrationReading: "44:12 min:sec" },
            { _rowId: "b", masterInstrumentReadings: "44:12 min:sec", unitUnderCalibrationReading: "33:42 min:sec" },
            { _rowId: "c", masterInstrumentReadings: "10:75 min:sec", unitUnderCalibrationReading: "11:00 min:sec" },
        ]} onRows={onRows} />);
        const first = onRows.mock.calls[0][0];
        expect(first.map((r) => r.errorIn)).toEqual(["10.30 min:sec", "-10.30 min:sec", "NA"]);
    });

    it("hydrated rows get errorIn computed on load (same keys as before)", () => {
        const onRows = vi.fn();
        render(<Host initial={rowsOf(2)} onRows={onRows} />);
        const first = onRows.mock.calls[0][0];
        expect(first.map((r) => [r.errorIn, r.errorIn1, r.errorIn2])).toEqual([["0.5 °C", "", ""], ["0.5 °C", "", ""]]);
    });

    it("adding a row appends an initialised row with computed errors", () => {
        const onRows = vi.fn();
        render(<Host initial={rowsOf(1)} onRows={onRows} />);
        onRows.mockClear();
        fireEvent.click(screen.getByText("Add Row"));
        const last = onRows.mock.calls.at(-1)[0];
        expect(last).toHaveLength(2);
        // Current behaviour: toggleable columns initialise their split keys,
        // the error column its single key; errors are computed.
        expect(Object.keys(last[1]).sort()).toEqual([
            "_rowId", "errorIn", "errorIn1", "errorIn2",
            "masterInstrumentReadings1", "masterInstrumentReadings2",
            "unitUnderCalibrationReading1", "unitUnderCalibrationReading2",
        ].sort());
        expect(last[1]).toMatchObject({ errorIn: "NA", errorIn1: "", errorIn2: "", masterInstrumentReadings1: "" });
    });

    it("splitting both reading columns switches to errorIn1 / errorIn2", () => {
        const onRows = vi.fn();
        render(<Host initial={[{ _rowId: "a", masterInstrumentReadings: "", unitUnderCalibrationReading: "" }]} onRows={onRows} />);
        const splitSwitch = (label) =>
            screen.getAllByRole("switch").find((s) => s.parentElement?.textContent.trim() === label);
        act(() => { splitSwitch("Master Instrument Readings in").click(); });
        // One column split: error uses reading 2 of the split column (empty -> NA).
        expect(onRows.mock.calls.at(-1)[0][0]).toMatchObject({ errorIn: "NA", errorIn1: "", errorIn2: "" });
        act(() => { splitSwitch("Unit Under Calibration Readings in").click(); });
        const last = onRows.mock.calls.at(-1)[0];
        expect(last[0]).toMatchObject({ errorIn: "", errorIn1: "NA", errorIn2: "NA" });
        expect(screen.getAllByText(/^Error in/).length).toBe(2);
    });

    it("read-only grids never emit changes", () => {
        const onRows = vi.fn();
        render(<Host initial={rowsOf(1)} onRows={onRows} disabled />);
        onRows.mockClear();
        fireEvent.change(masterInputs()[0], { target: { value: "99" } });
        expect(onRows).not.toHaveBeenCalled();
    });

    it("the unplanned calibration column set behaves the same", () => {
        const onRows = vi.fn();
        render(<Host initial={rowsOf(2)} columns={UN_COLUMNS} onRows={onRows} />);
        onRows.mockClear();
        fireEvent.change(masterInputs()[1], { target: { value: "10" } });
        const last = onRows.mock.calls.at(-1)[0];
        expect(last[1]).toMatchObject({ masterInstrumentReadings: "10 °C", errorIn: "1.5 °C" });
    });
});

describe("UserDynamicGrid — render cost per keystroke", () => {
    it.each([10, 50, 100])("with %i rows, typing in one cell re-renders only that row's inputs", (n) => {
        render(<Host initial={rowsOf(n)} />);
        renders.symbolic = 0;
        fireEvent.change(masterInputs()[0], { target: { value: "12" } });
        // 2 symbolic inputs per row (master + UUC). Only the edited row should
        // re-render; before the optimisation every row did (2 x n).
        console.info(`[grid] rows=${n} symbolic input renders per keystroke=${renders.symbolic}`);
        expect(renders.symbolic).toBeLessThanOrEqual(4);
    });
});
