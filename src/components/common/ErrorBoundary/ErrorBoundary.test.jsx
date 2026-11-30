import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import ErrorBoundary from "./ErrorBoundary";

const Boom = ({ crash = true }) => {
    if (crash) throw new Error("kaboom");
    return <p>page content</p>;
};

describe("ErrorBoundary", () => {
    let consoleError;
    beforeEach(() => {
        // React logs caught render errors; keep test output clean.
        consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    });
    afterEach(() => consoleError.mockRestore());

    it("renders children when nothing throws", () => {
        render(
            <ErrorBoundary>
                <Boom crash={false} />
            </ErrorBoundary>
        );
        expect(screen.getByText("page content")).toBeTruthy();
    });

    it("shows a recovery screen instead of a blank page when a child crashes", () => {
        render(
            <ErrorBoundary>
                <Boom />
            </ErrorBoundary>
        );
        expect(screen.getByRole("alert")).toBeTruthy();
        expect(screen.getByText("Something went wrong")).toBeTruthy();
        expect(screen.getByText("Try again")).toBeTruthy();
    });

    it("clears the error when resetKey changes (user navigates to another page)", () => {
        const { rerender } = render(
            <ErrorBoundary resetKey="/user/a">
                <Boom />
            </ErrorBoundary>
        );
        expect(screen.getByRole("alert")).toBeTruthy();

        rerender(
            <ErrorBoundary resetKey="/user/b">
                <Boom crash={false} />
            </ErrorBoundary>
        );
        expect(screen.queryByRole("alert")).toBeNull();
        expect(screen.getByText("page content")).toBeTruthy();
    });

    it("'Try again' re-renders the children", () => {
        let crash = true;
        const Flaky = () => <Boom crash={crash} />;
        render(
            <ErrorBoundary>
                <Flaky />
            </ErrorBoundary>
        );
        crash = false;
        fireEvent.click(screen.getByText("Try again"));
        expect(screen.getByText("page content")).toBeTruthy();
    });

    it("explains a failed code-chunk load as an update and offers reload", () => {
        const ChunkFail = () => {
            throw new TypeError("Failed to fetch dynamically imported module: /assets/x.js");
        };
        render(
            <ErrorBoundary>
                <ChunkFail />
            </ErrorBoundary>
        );
        expect(screen.getByText("A new version is available")).toBeTruthy();
        expect(screen.getByText("Reload page")).toBeTruthy();
        expect(screen.queryByText("Try again")).toBeNull();
    });
});
