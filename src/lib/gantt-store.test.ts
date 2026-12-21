import { describe, expect, it } from "vitest";
import {
	addDependency,
	addLegendEntry,
	addWorkItem,
	addWorkstream,
	createProject,
	deleteDependency,
	deleteLegendEntry,
	deleteWorkItem,
	deleteWorkstream,
	moveWorkItemToWorkstream,
	pickWorkstreamColor,
	reorderWorkstreams,
	updateLegendEntry,
	updateWorkItem,
	updateWorkstream,
	WORKSTREAM_PALETTE,
} from "./gantt-store";

describe("pickWorkstreamColor", () => {
	it("starts at the top of the palette when nothing is used", () => {
		expect(pickWorkstreamColor([])).toBe(WORKSTREAM_PALETTE[0]);
	});

	it("skips colors already in use", () => {
		expect(pickWorkstreamColor([WORKSTREAM_PALETTE[0]])).toBe(
			WORKSTREAM_PALETTE[1],
		);
	});

	it("reuses the gap left by a deleted workstream", () => {
		const used = [WORKSTREAM_PALETTE[0], WORKSTREAM_PALETTE[2]];
		expect(pickWorkstreamColor(used)).toBe(WORKSTREAM_PALETTE[1]);
	});

	it("ignores case when comparing", () => {
		expect(pickWorkstreamColor([WORKSTREAM_PALETTE[0].toUpperCase()])).toBe(
			WORKSTREAM_PALETTE[1],
		);
	});

	it("generates a fresh color once the palette is exhausted", () => {
		const color = pickWorkstreamColor([...WORKSTREAM_PALETTE]);
		expect(color).toMatch(/^#[0-9a-f]{6}$/);
		expect(WORKSTREAM_PALETTE).not.toContain(color);
	});

	it("keeps generating distinct colors well past the palette", () => {
		const used = [...WORKSTREAM_PALETTE];
		for (let i = 0; i < 40; i++) {
			const next = pickWorkstreamColor(used);
			expect(used).not.toContain(next);
			used.push(next);
		}
		expect(new Set(used).size).toBe(used.length);
	});
});

describe("addWorkstream colors", () => {
	it("gives every workstream a different color", () => {
		let project = createProject("Test");
		for (let i = 0; i < 20; i++) {
			project = addWorkstream(project, `WS ${i}`);
		}
		const colors = project.workstreams.map((ws) => ws.color);
		expect(new Set(colors).size).toBe(colors.length);
	});

	it("does not repeat a color after a delete in the middle", () => {
		let project = createProject("Test");
		project = addWorkstream(project, "Second");
		project = addWorkstream(project, "Third");
		// Drop the middle one, then add — the old count-based assignment
		// handed the new workstream the third one's color.
		project = deleteWorkstream(project, project.workstreams[1].id);
		project = addWorkstream(project, "Fourth");
		const colors = project.workstreams.map((ws) => ws.color);
		expect(new Set(colors).size).toBe(colors.length);
	});
});

describe("workstream operations", () => {
	it("updates, deletes and renumbers workstreams", () => {
		let p = createProject("T");
		p = addWorkstream(p, "Two");
		p = addWorkstream(p, "Three");
		p = updateWorkstream(p, p.workstreams[1].id, { label: "Renamed" });
		expect(p.workstreams[1].label).toBe("Renamed");
		p = deleteWorkstream(p, p.workstreams[0].id);
		expect(p.workstreams.map((w) => w.order)).toEqual([0, 1]);
	});

	it("deleting a workstream removes its items and their dependencies", () => {
		let p = createProject("T");
		p = addWorkstream(p, "Two");
		const [ws1, ws2] = p.workstreams;
		p = addWorkItem(p, ws2.id, "Other");
		const first = p.workItems.find((w) => w.workstreamId === ws1.id)!;
		const other = p.workItems.find((w) => w.workstreamId === ws2.id)!;
		p = addDependency(p, first.id, other.id);
		p = deleteWorkstream(p, ws2.id);
		expect(p.workItems.map((w) => w.id)).toEqual([first.id]);
		expect(p.dependencies).toEqual([]);
	});

	it("reorders workstreams and rewrites order", () => {
		let p = createProject("T");
		p = addWorkstream(p, "Two");
		p = reorderWorkstreams(p, [...p.workstreams].reverse());
		expect(p.workstreams.map((w) => w.label)).toEqual(["Two", "Phase 1"]);
		expect(p.workstreams.map((w) => w.order)).toEqual([0, 1]);
	});
});

describe("work item operations", () => {
	it("defaults to a five-day item with the next order in the workstream", () => {
		const p = createProject("T");
		const next = addWorkItem(p, p.workstreams[0].id, "New", "2025-03-01");
		const added = next.workItems[next.workItems.length - 1];
		expect(added.endDate).toBe("2025-03-05");
		expect(added.order).toBe(1);
		expect(added.legendEntryId).toBeNull();
		expect("lane" in added).toBe(false);
	});

	it("stores an explicit lane, legend entry and end date", () => {
		const p = createProject("T");
		const next = addWorkItem(
			p,
			p.workstreams[0].id,
			"New",
			"2025-03-01",
			"2025-03-20",
			p.legend[0].id,
			0,
		);
		const added = next.workItems[next.workItems.length - 1];
		expect(added).toMatchObject({
			endDate: "2025-03-20",
			legendEntryId: p.legend[0].id,
			lane: 0,
		});
	});

	it("updates only the targeted item", () => {
		let p = createProject("T");
		p = addWorkItem(p, p.workstreams[0].id, "B");
		const [a, b] = p.workItems;
		p = updateWorkItem(p, b.id, { title: "B2" });
		expect(p.workItems.find((w) => w.id === a.id)?.title).toBe(a.title);
		expect(p.workItems.find((w) => w.id === b.id)?.title).toBe("B2");
	});

	it("moves an item to another workstream, dropping its lane", () => {
		let p = createProject("T");
		p = addWorkstream(p, "Two");
		const [ws1, ws2] = p.workstreams;
		p = addWorkItem(p, ws1.id, "Laned", undefined, undefined, undefined, 3);
		const laned = p.workItems[p.workItems.length - 1];
		const moved = moveWorkItemToWorkstream(p, laned.id, ws2.id);
		const after = moved.workItems.find((w) => w.id === laned.id)!;
		expect(after.workstreamId).toBe(ws2.id);
		expect(after.order).toBe(0);
		expect("lane" in after).toBe(false);
		const withLane = moveWorkItemToWorkstream(p, laned.id, ws2.id, 1);
		expect(withLane.workItems.find((w) => w.id === laned.id)?.lane).toBe(1);
	});

	it("returns the same project for a no-op or unknown move", () => {
		const p = createProject("T");
		const item = p.workItems[0];
		expect(moveWorkItemToWorkstream(p, item.id, item.workstreamId)).toBe(p);
		expect(moveWorkItemToWorkstream(p, "nope", "x")).toBe(p);
	});

	it("deleting an item removes the dependencies touching it", () => {
		let p = createProject("T");
		p = addWorkItem(p, p.workstreams[0].id, "B");
		p = addWorkItem(p, p.workstreams[0].id, "C");
		const [a, b, c] = p.workItems;
		p = addDependency(p, a.id, b.id);
		p = addDependency(p, b.id, c.id);
		p = addDependency(p, a.id, c.id);
		p = deleteWorkItem(p, b.id);
		expect(p.workItems.map((w) => w.id)).toEqual([a.id, c.id]);
		expect(p.dependencies).toHaveLength(1);
		expect(p.dependencies[0]).toMatchObject({
			fromItemId: a.id,
			toItemId: c.id,
		});
	});
});

describe("dependency operations", () => {
	it("ignores a duplicate dependency and deletes by id", () => {
		let p = createProject("T");
		p = addWorkItem(p, p.workstreams[0].id, "B");
		const [a, b] = p.workItems;
		p = addDependency(p, a.id, b.id);
		expect(addDependency(p, a.id, b.id)).toBe(p);
		p = deleteDependency(p, p.dependencies[0].id);
		expect(p.dependencies).toEqual([]);
	});
});

describe("legend operations", () => {
	it("adds, updates and deletes entries, unlinking items that used them", () => {
		let p = createProject("T");
		p = addLegendEntry(p, "Ops", "#123456");
		const entry = p.legend[p.legend.length - 1];
		expect(entry).toMatchObject({ label: "Ops", color: "#123456" });
		p = updateLegendEntry(p, entry.id, { label: "Operations" });
		expect(p.legend.find((l) => l.id === entry.id)?.label).toBe("Operations");
		p = updateWorkItem(p, p.workItems[0].id, { legendEntryId: entry.id });
		p = deleteLegendEntry(p, entry.id);
		expect(p.legend.find((l) => l.id === entry.id)).toBeUndefined();
		expect(p.workItems[0].legendEntryId).toBeNull();
	});
});
