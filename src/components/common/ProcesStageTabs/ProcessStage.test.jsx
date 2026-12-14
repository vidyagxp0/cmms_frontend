import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import ProcessStage from "./ProcessStage";

// Stages of the default process a panel fetches before the record loads.
const WRONG_PROCESS_STAGES = [
    { id: 22, name: "Opened" },
    { id: 23, name: "Wrong Review" },
];

// Stages of the record's real process.
const REAL_STAGES = [
    { id: 7, name: "Opened" },
    { id: 8, name: "Reviewed By HOD/Designee" },
    { id: 9, name: "Verified By QA" },
    { id: 10, name: "Closed - Done" },
];

const isSkeleton = (container) => container.querySelector(".animate-pulse") !== null;

afterEach(() => {
    vi.useRealTimers();
});

describe("ProcessStage", () => {
    it("shows the skeleton while stages are loading", () => {
        const { container } = render(
            <ProcessStage stages={REAL_STAGES} activeStageId={8} loading />
        );
        expect(isSkeleton(container)).toBe(true);
        expect(screen.queryByText("Verified By QA")).toBeNull();
    });

    it("shows the skeleton while the active stage is unknown", () => {
        const { container } = render(
            <ProcessStage stages={REAL_STAGES} activeStageId={null} loading={false} />
        );
        expect(isSkeleton(container)).toBe(true);
    });

    it("keeps the skeleton while the loaded stages belong to another process", () => {
        const { container } = render(
            <ProcessStage stages={WRONG_PROCESS_STAGES} activeStageId={8} loading={false} />
        );
        expect(isSkeleton(container)).toBe(true);
        expect(screen.queryByText("Wrong Review")).toBeNull();
    });

    it("shows the stages once the active stage is in the list", () => {
        const { container, rerender } = render(
            <ProcessStage stages={WRONG_PROCESS_STAGES} activeStageId={8} loading={false} />
        );
        rerender(<ProcessStage stages={REAL_STAGES} activeStageId={8} loading={false} />);

        expect(isSkeleton(container)).toBe(false);
        expect(screen.getByText("Reviewed By HOD/Designee")).toBeTruthy();
        expect(screen.queryByText("Wrong Review")).toBeNull();
    });

    it("shows the cancelled stage even when it is missing from the list", () => {
        const { container } = render(
            <ProcessStage
                stages={REAL_STAGES}
                activeStageId={11}
                cancelledStageId={11}
                loading={false}
            />
        );
        expect(isSkeleton(container)).toBe(false);
        expect(screen.getByText("close - cancelled")).toBeTruthy();
    });

    it("stops waiting and renders after the timeout if the stage never appears", () => {
        vi.useFakeTimers();
        const { container } = render(
            <ProcessStage stages={REAL_STAGES} activeStageId={99} loading={false} />
        );
        expect(isSkeleton(container)).toBe(true);

        act(() => {
            vi.advanceTimersByTime(4000);
        });

        expect(isSkeleton(container)).toBe(false);
        expect(screen.getByText("Verified By QA")).toBeTruthy();
    });
});
