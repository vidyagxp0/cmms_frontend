import { describe, it, expect } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { useEffect, useState } from "react";
import { MemoryRouter, Route, Routes, useNavigate, useParams } from "react-router-dom";
import KeyedByParams from "./KeyedByParams";

// Simulates a record page whose detail request for record 1 answers late.
const pending = {};
const fetchRecord = (id) => new Promise((resolve) => { pending[id] = () => resolve(`record ${id}`); });

let goTo;
const Panel = () => {
    const { recordId } = useParams();
    const [title, setTitle] = useState("loading");
    goTo = useNavigate();
    useEffect(() => { fetchRecord(recordId).then(setTitle); }, [recordId]);
    return <h1>{title}</h1>;
};

describe("KeyedByParams", () => {
    it("a late response for the previous record never shows on the new record", async () => {
        render(
            <MemoryRouter initialEntries={["/panel/1"]}>
                <Routes>
                    <Route path="/panel/:recordId" element={<KeyedByParams><Panel /></KeyedByParams>} />
                </Routes>
            </MemoryRouter>
        );
        expect(screen.getByRole("heading").textContent).toBe("loading");

        await act(async () => goTo("/panel/2"));
        // Fresh instance for record 2 (state does not carry over from record 1).
        expect(screen.getByRole("heading").textContent).toBe("loading");

        await act(async () => pending[2]());
        expect(screen.getByRole("heading").textContent).toBe("record 2");

        // Record 1's slow response arrives last: it must be ignored.
        await act(async () => pending[1]());
        expect(screen.getByRole("heading").textContent).toBe("record 2");
    });
});
