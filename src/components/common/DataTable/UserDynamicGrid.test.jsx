import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

// Count calls to the unit parser used by the grid (behaviour unchanged: the
// real implementation is called through).
const parseSpy = vi.hoisted(() => ({ count: 0 }));
vi.mock("../SymbolicInput/SymbolicInput", async (importOriginal) => {
    const actual = await importOriginal();
    return {
        ...actual,
        parseValueAndUnit: (...args) => {
            parseSpy.count += 1;
            return actual.parseValueAndUnit(...args);
        },
    };
});

import UserDynamicGrid from "./UserDynamicGrid";
import { CALIBRATED_BY_COLUMNS } from "../../../pages/user/CalibrationPlanner/calibrationColumn";

const renderGrid = (rows) =>
    render(
        <MemoryRouter>
            <UserDynamicGrid
                columns={CALIBRATED_BY_COLUMNS}
                value={rows}
                onChange={() => {}}
                rowKey="_rowId"
                checkPermission={false}
            />
        </MemoryRouter>
    );

const readingRows = (n, masterUnit = "°C", uucUnit = "°C") =>
    Array.from({ length: n }, (_, i) => ({
        _rowId: `r${i}`,
        masterInstrumentReadings: `${10 + i} ${masterUnit}`.trim(),
        unitUnderCalibrationReading: `${10 + i}.5 ${uucUnit}`.trim(),
    }));

// Each reading column header has a "split readings" switch followed by a
// "Symbol" switch; these helpers pick the Symbol ones.
const symbolSwitches = () =>
    screen.getAllByRole("switch").filter((s) => s.parentElement?.textContent.trim() === "Symbol");

describe("UserDynamicGrid — calibration results (behaviour preserved)", () => {
    it("shows the saved unit as the header symbol and the computed error per row", () => {
        renderGrid(readingRows(2));
        // Header symbol switches are ON because every saved reading has a unit.
        const switches = symbolSwitches();
        expect(switches).toHaveLength(2);
        switches.forEach((s) => expect(s.getAttribute("aria-checked")).toBe("true"));
        // Readings are shown without the unit (unit lives in the header);
        // Error = UUC - Master in the same unit.
        expect(screen.getByDisplayValue("10")).toBeTruthy();
        expect(screen.getByDisplayValue("10.5")).toBeTruthy();
        expect(screen.getAllByDisplayValue("0.5 °C")).toHaveLength(2);
        expect(screen.queryByText("Mixed existing units")).toBeNull();
    });

    it("flags mixed units in the header and shows NA for mismatched units", () => {
        const rows = [
            { _rowId: "a", masterInstrumentReadings: "10 °C", unitUnderCalibrationReading: "10.5 °C" },
            { _rowId: "b", masterInstrumentReadings: "10 Bar", unitUnderCalibrationReading: "10.5 °C" },
        ];
        renderGrid(rows);
        expect(screen.getByText("Mixed existing units")).toBeTruthy();
        expect(screen.getByDisplayValue("0.5 °C")).toBeTruthy();
        expect(screen.getByDisplayValue("NA")).toBeTruthy();
    });

    it("leaves the header symbol OFF when saved readings have no unit", () => {
        renderGrid(readingRows(2, "", ""));
        symbolSwitches().forEach((s) => expect(s.getAttribute("aria-checked")).toBe("false"));
        // Plain numbers: error is the plain difference.
        expect(screen.getAllByDisplayValue("0.5")).toHaveLength(2);
    });
});

describe("UserDynamicGrid — unit parsing cost", () => {
    it("parses saved units in linear (not quadratic) time as rows grow", () => {
        parseSpy.count = 0;
        const { unmount } = renderGrid(readingRows(20));
        const at20 = parseSpy.count;
        unmount();

        parseSpy.count = 0;
        renderGrid(readingRows(40));
        const at40 = parseSpy.count;

        // Doubling the rows should roughly double the work (ratio ~2).
        // Before the fix it roughly quadrupled (ratio ~4).
        expect(at40 / at20).toBeLessThan(2.6);
    });
});
