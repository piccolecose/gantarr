import { describe, expect, it } from "vitest";
import type { GanttProject, WorkItem } from "../types";
import {
	buildLayout,
	getItemColor,
	getTaskRowIndex,
	getWorkstreamAtRow,
} from "./gantt-layout";

function item(id: string, ws: string, start: string, end: string, extra = {}) {
	return {
		id,
		workstreamId: ws,
		title: id,
		startDate: start,
		endDate: end,
		legendEntryId: null,
		order: 0,
		...extra,
	} as WorkItem;
}

function project(workItems: WorkItem[]): GanttProject {
	return {
		id: "p",
		name: "P",
		workstreams: [
			{ id: "b", label: "B", order: 1, color: "#222222" },
			{ id: "a", label: "A", order: 0, color: "#111111" },
		],
		workItems,
		dependencies: [],
		legend: [{ id: "l1", label: "L", color: "#abcdef" }],
		createdAt: "",
		updatedAt: "",
	};
}

describe("buildLayout", () => {
	it("gives an empty workstream one placeholder row, ordered by `order`", () => {
		const layout = buildLayout(project([]));
		expect(layout.totalRows).toBe(2);
		expect(layout.bands).toEqual([
			{ workstreamId: "a", startRow: 0, span: 1 },
			{ workstreamId: "b", startRow: 1, span: 1 },
		]);
	});

	it("packs non-overlapping tasks into one lane and overlapping into two", () => {
		const layout = buildLayout(
			project([
				item("t1", "a", "2025-01-01", "2025-01-05"),
				item("t2", "a", "2025-01-06", "2025-01-10"),
				item("t3", "a", "2025-01-03", "2025-01-08"),
			]),
		);
		expect(getTaskRowIndex(layout, "t1")).toBe(0);
		expect(getTaskRowIndex(layout, "t2")).toBe(0);
		expect(getTaskRowIndex(layout, "t3")).toBe(1);
		expect(layout.bands[0].span).toBe(2);
		expect(getTaskRowIndex(layout, "b-missing")).toBe(-1);
	});

	it("honours explicit lanes and packs implicit tasks around them", () => {
		const layout = buildLayout(
			project([
				item("fixed", "a", "2025-01-01", "2025-01-10", { lane: 2 }),
				item("free", "a", "2025-01-01", "2025-01-10"),
			]),
		);
		expect(getTaskRowIndex(layout, "fixed")).toBe(2);
		expect(getTaskRowIndex(layout, "free")).toBe(0);
		expect(layout.bands[0].span).toBe(3);
		expect(layout.bands[1].startRow).toBe(3);
	});

	it("orders explicit tasks in one lane by start date", () => {
		const layout = buildLayout(
			project([
				item("late", "a", "2025-02-01", "2025-02-05", { lane: 0 }),
				item("early", "a", "2025-01-01", "2025-01-05", { lane: 0 }),
				item("early2", "a", "2025-01-01", "2025-01-03", { lane: 0 }),
			]),
		);
		expect(layout.taskPositions.size).toBe(3);
		expect(layout.bands[0].span).toBe(1);
	});

	it("sorts implicit tasks with equal start by end date", () => {
		const layout = buildLayout(
			project([
				item("long", "a", "2025-01-01", "2025-01-09"),
				item("short", "a", "2025-01-01", "2025-01-02"),
			]),
		);
		expect(getTaskRowIndex(layout, "short")).toBe(0);
		expect(getTaskRowIndex(layout, "long")).toBe(1);
	});
});

describe("getWorkstreamAtRow", () => {
	it("finds the owning workstream, or null outside the chart", () => {
		const layout = buildLayout(
			project([
				item("t1", "a", "2025-01-01", "2025-01-05"),
				item("t2", "a", "2025-01-02", "2025-01-06"),
			]),
		);
		expect(getWorkstreamAtRow(layout, 1)).toBe("a");
		expect(getWorkstreamAtRow(layout, 2)).toBe("b");
		expect(getWorkstreamAtRow(layout, 99)).toBeNull();
	});
});

describe("getItemColor", () => {
	const p = project([]);
	const ws = p.workstreams[1];

	it("prefers the legend colour", () => {
		const i = item("t", "a", "2025-01-01", "2025-01-02", {
			legendEntryId: "l1",
		});
		expect(getItemColor(i, ws, p)).toBe("#abcdef");
	});

	it("falls back to the workstream colour when the legend entry is gone", () => {
		const i = item("t", "a", "2025-01-01", "2025-01-02", {
			legendEntryId: "gone",
		});
		expect(getItemColor(i, ws, p)).toBe("#111111");
	});

	it("uses grey when there is no workstream", () => {
		const i = item("t", "a", "2025-01-01", "2025-01-02");
		expect(getItemColor(i, undefined, p)).toBe("#94a3b8");
	});
});
