import { describe, it, expect, vi } from "vitest";
import { StrictMode, useState } from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import DataTable from "./DataTable";

const makeRows = (n, prefix = "Row") =>
    Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `${prefix} ${i + 1}` }));

/* ------------------------------------------------------------------ */
/* Server pagination callback                                          */
/* ------------------------------------------------------------------ */
const renderServerTable = (onPaginationChange) =>
    render(
        <StrictMode>
            <DataTable
                data={makeRows(10)}
                columns={[{ accessorKey: "name", header: "Name" }]}
                toolbar={false}
                searchable={false}
                pagination
                pageSize={10}
                pageSizeOptions={[10, 20, 50]}
                manualPagination
                pageCount={5}
                totalRows={50}
                onPaginationChange={onPaginationChange}
            />
        </StrictMode>
    );

describe("DataTable — server pagination callback", () => {
    it("requests the next page exactly once per click, even under StrictMode", () => {
        const onPaginationChange = vi.fn();
        renderServerTable(onPaginationChange);

        fireEvent.click(screen.getByRole("button", { name: "Next page" }));

        // Regression: the callback used to run inside a state updater, which
        // React StrictMode invokes twice -> two identical list API requests.
        expect(onPaginationChange).toHaveBeenCalledTimes(1);
        expect(onPaginationChange).toHaveBeenCalledWith({ pageIndex: 1, pageSize: 10 });
    });

    it("passes the same page/size values as before for consecutive clicks and size changes", () => {
        const onPaginationChange = vi.fn();
        renderServerTable(onPaginationChange);

        fireEvent.click(screen.getByRole("button", { name: "Next page" }));
        fireEvent.click(screen.getByRole("button", { name: "Next page" }));
        expect(onPaginationChange).toHaveBeenNthCalledWith(1, { pageIndex: 1, pageSize: 10 });
        expect(onPaginationChange).toHaveBeenNthCalledWith(2, { pageIndex: 2, pageSize: 10 });

        fireEvent.change(screen.getByRole("combobox"), { target: { value: "20" } });
        expect(onPaginationChange).toHaveBeenCalledTimes(3);
        expect(onPaginationChange.mock.calls[2][0].pageSize).toBe(20);
    });
});

/* ------------------------------------------------------------------ */
/* Memoised body: unrelated parent re-renders must not re-render rows, */
/* but every real change must still show up.                           */
/* ------------------------------------------------------------------ */
describe("DataTable — table body re-rendering", () => {
    // Mirrors a dashboard: search text lives in the parent; data/columns are stable.
    const setup = ({ selectable = false } = {}) => {
        const cellSpy = vi.fn();
        let api = {};
        const Page = () => {
            const [search, setSearch] = useState("");
            const [data, setData] = useState(() => makeRows(5));
            const [suffix, setSuffix] = useState("");
            const [columns, setColumns] = useState(() => [
                {
                    accessorKey: "name",
                    header: "Name",
                    cell: ({ getValue }) => {
                        cellSpy();
                        return <span>{getValue()}</span>;
                    },
                },
            ]);
            api = { setSearch, setData, setSuffix, setColumns, suffix };
            return (
                <>
                    <input aria-label="search" value={search} onChange={(e) => setSearch(e.target.value)} />
                    <DataTable
                        data={data}
                        columns={columns}
                        toolbar={false}
                        pagination={false}
                        selectable={selectable}
                    />
                </>
            );
        };
        render(<Page />);
        return { cellSpy, api: () => api };
    };

    it("does not re-render rows when only unrelated parent state changes (typing in a filter)", () => {
        const { cellSpy } = setup();
        expect(cellSpy).toHaveBeenCalledTimes(5);
        cellSpy.mockClear();

        fireEvent.change(screen.getByLabelText("search"), { target: { value: "abc" } });
        fireEvent.change(screen.getByLabelText("search"), { target: { value: "abcd" } });

        expect(cellSpy).not.toHaveBeenCalled();
        expect(screen.getByText("Row 1")).toBeTruthy();
    });

    it("re-renders when the data changes", () => {
        const { api } = setup();
        act(() => api().setData(makeRows(3, "Fresh")));
        expect(screen.getByText("Fresh 1")).toBeTruthy();
        expect(screen.queryByText("Row 1")).toBeNull();
        expect(screen.getAllByRole("row")).toHaveLength(1 + 3); // header + rows
    });

    it("re-renders when the column definitions change", () => {
        const { api } = setup();
        act(() =>
            api().setColumns([
                { accessorKey: "name", header: "Name", cell: ({ getValue }) => <b>{`Changed ${getValue()}`}</b> },
            ])
        );
        expect(screen.getByText("Changed Row 1")).toBeTruthy();
    });

    it("re-renders when sorting changes", () => {
        const { api } = setup();
        act(() => api().setData([{ id: 1, name: "b" }, { id: 2, name: "a" }, { id: 3, name: "c" }]));
        const firstCell = () => screen.getAllByRole("row")[1].textContent;
        expect(firstCell()).toBe("b");
        fireEvent.click(screen.getByText("Name")); // header sort toggle
        expect(firstCell()).toBe("a");
    });

    it("re-renders the selected state when a row is selected", () => {
        setup({ selectable: true });
        const rowCheckbox = screen.getAllByRole("checkbox")[1]; // [0] = select-all
        const firstRow = screen.getAllByRole("row")[1];
        expect(firstRow.className).not.toContain("bg-[#E8F0ED]");
        fireEvent.click(rowCheckbox);
        expect(screen.getAllByRole("row")[1].className).toContain("bg-[#E8F0ED]");
        expect(screen.getAllByRole("checkbox")[1].checked).toBe(true);
    });

    it("shows the empty state, and updates it when the props change", () => {
        const { api } = setup();
        act(() => api().setData([]));
        expect(screen.getByText("No data found")).toBeTruthy();
    });
});
