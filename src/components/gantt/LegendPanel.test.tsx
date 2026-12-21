import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { GanttProvider, useGantt } from "#/lib/gantt-context";
import { createProject } from "#/lib/gantt-store";
import LegendPanel from "./LegendPanel";

afterEach(cleanup);

function Probe() {
	const { project } = useGantt();
	return (
		<output data-testid="legend">
			{project.legend.map((l) => l.label).join(",")}
		</output>
	);
}

function renderPanel() {
	return render(
		<GanttProvider initialProject={createProject("T")}>
			<LegendPanel />
			<Probe />
		</GanttProvider>,
	);
}

const legendText = () => screen.getByTestId("legend").textContent ?? "";

describe("LegendPanel", () => {
	it("lists the project's legend entries", () => {
		renderPanel();
		expect(screen.getByText("Development")).toBeTruthy();
		expect(screen.getByText("QA")).toBeTruthy();
	});

	it("adds a legend entry from the label field", () => {
		const { container } = renderPanel();
		fireEvent.click(container.querySelector("button[data-no-export]")!);
		const input = screen.getByPlaceholderText("Label...");
		fireEvent.change(input, { target: { value: "  Ops  " } });
		fireEvent.keyDown(input, { key: "Enter" });
		expect(legendText().endsWith(",Ops")).toBe(true);
		expect(screen.queryByPlaceholderText("Label...")).toBeNull();
	});

	it("ignores a blank label and cancels on Escape", () => {
		const { container } = renderPanel();
		fireEvent.click(container.querySelector("button[data-no-export]")!);
		const input = screen.getByPlaceholderText("Label...");
		fireEvent.change(input, { target: { value: "   " } });
		fireEvent.keyDown(input, { key: "Enter" });
		expect(legendText()).not.toContain(",  ");
		expect(legendText().split(",")).toHaveLength(5);
		fireEvent.keyDown(input, { key: "Escape" });
		expect(screen.queryByPlaceholderText("Label...")).toBeNull();
	});

	it("renames an entry after clicking it", () => {
		renderPanel();
		fireEvent.click(screen.getByText("Design"));
		const input = screen.getByDisplayValue("Design");
		fireEvent.change(input, { target: { value: "Visual" } });
		fireEvent.keyDown(input, { key: "Enter" });
		expect(legendText()).toContain("Visual");
		expect(legendText()).not.toContain("Design");
	});

	it("discards an edit on Escape", () => {
		renderPanel();
		fireEvent.click(screen.getByText("Design"));
		const input = screen.getByDisplayValue("Design");
		fireEvent.change(input, { target: { value: "Visual" } });
		fireEvent.keyDown(input, { key: "Escape" });
		expect(legendText()).toContain("Design");
	});

	it("deletes the entry being edited", () => {
		renderPanel();
		fireEvent.click(screen.getByText("QA"));
		const buttons = screen
			.getByDisplayValue("QA")
			.parentElement!.querySelectorAll("button");
		fireEvent.click(buttons[buttons.length - 1]);
		expect(legendText()).not.toContain("QA");
	});

	it("toggles whether an entry shows in the Workstreams view", () => {
		renderPanel();
		fireEvent.click(screen.getByText("Design"));
		const toggle = screen.getByTitle(/Hidden in the Workstreams view/);
		fireEvent.click(toggle);
		expect(screen.getByTitle(/Shown in the Workstreams view/)).toBeTruthy();
	});
});
