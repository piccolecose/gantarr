import { act, cleanup, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { GanttProvider, useGantt } from "./gantt-context";
import { createProject } from "./gantt-store";

function setup() {
	const initial = createProject("Test");
	const wrapper = ({ children }: { children: ReactNode }) => (
		<GanttProvider initialProject={initial}>{children}</GanttProvider>
	);
	return { initial, ...renderHook(() => useGantt(), { wrapper }) };
}

afterEach(cleanup);

describe("useGantt", () => {
	it("throws outside the provider", () => {
		expect(() => renderHook(() => useGantt())).toThrow(/GanttProvider/);
	});

	it("starts clean with no history", () => {
		const { result, initial } = setup();
		expect(result.current.project).toBe(initial);
		expect(result.current.isDirty).toBe(false);
		expect(result.current.canUndo).toBe(false);
		expect(result.current.canRedo).toBe(false);
	});

	it("marks dirty on edit and clean on markClean", () => {
		const { result } = setup();
		act(() => result.current.addWorkstream("Two"));
		expect(result.current.project.workstreams).toHaveLength(2);
		expect(result.current.isDirty).toBe(true);
		act(() => result.current.markClean());
		expect(result.current.isDirty).toBe(false);
	});

	it("undoes and redoes edits", () => {
		const { result, initial } = setup();
		act(() => result.current.addWorkstream("Two"));
		expect(result.current.canUndo).toBe(true);
		act(() => result.current.undo());
		expect(result.current.project).toBe(initial);
		expect(result.current.canRedo).toBe(true);
		act(() => result.current.redo());
		expect(result.current.project.workstreams).toHaveLength(2);
		expect(result.current.canRedo).toBe(false);
	});

	it("undo and redo do nothing with empty history", () => {
		const { result, initial } = setup();
		act(() => {
			result.current.undo();
			result.current.redo();
		});
		expect(result.current.project).toBe(initial);
		expect(result.current.isDirty).toBe(false);
	});

	it("a new edit clears the redo stack", () => {
		const { result } = setup();
		act(() => result.current.addWorkstream("Two"));
		act(() => result.current.undo());
		act(() => result.current.addWorkstream("Three"));
		expect(result.current.canRedo).toBe(false);
	});

	it("records every mutation made in one event", () => {
		const { result } = setup();
		act(() => {
			result.current.addWorkstream("Two");
			result.current.addWorkstream("Three");
		});
		expect(result.current.project.workstreams).toHaveLength(3);
		act(() => result.current.undo());
		expect(result.current.project.workstreams).toHaveLength(2);
	});

	it("does not record history for a no-op update", () => {
		const { result } = setup();
		act(() => result.current.setProject(result.current.project));
		expect(result.current.canUndo).toBe(false);
	});

	it("caps history at 100 entries", () => {
		const { result } = setup();
		for (let i = 0; i < 105; i++) {
			act(() => result.current.addWorkstream(`W${i}`));
		}
		for (let i = 0; i < 100; i++) act(() => result.current.undo());
		expect(result.current.canUndo).toBe(false);
		expect(result.current.project.workstreams).toHaveLength(6);
	});

	it("edits work items, dependencies and legend entries", () => {
		const { result } = setup();
		const ws = result.current.project.workstreams[0];
		act(() => result.current.addWorkItem(ws.id, "B", "2025-01-01"));
		const [a, b] = result.current.project.workItems;
		act(() => result.current.updateWorkItem(b.id, { title: "B2" }));
		act(() => result.current.addDependency(a.id, b.id));
		expect(result.current.project.dependencies).toHaveLength(1);
		const depId = result.current.project.dependencies[0].id;
		act(() => result.current.deleteDependency(depId));
		expect(result.current.project.dependencies).toHaveLength(0);

		act(() => result.current.addLegendEntry("Ops", "#123456"));
		const entry = result.current.project.legend.at(-1)!;
		act(() => result.current.updateLegendEntry(entry.id, { label: "Ops2" }));
		expect(result.current.project.legend.at(-1)?.label).toBe("Ops2");
		act(() => result.current.deleteLegendEntry(entry.id));
		expect(result.current.project.legend.find((l) => l.id === entry.id)).toBe(
			undefined,
		);

		act(() => result.current.addWorkstream("Two"));
		const ws2 = result.current.project.workstreams[1];
		act(() => result.current.updateWorkstream(ws2.id, { label: "Two!" }));
		act(() => result.current.moveWorkItemToWorkstream(b.id, ws2.id));
		expect(
			result.current.project.workItems.find((w) => w.id === b.id),
		).toMatchObject({ title: "B2", workstreamId: ws2.id });
		act(() => result.current.deleteWorkstream(ws2.id));
		expect(result.current.project.workItems.map((w) => w.id)).toEqual([a.id]);
	});

	it("deleting a work item clears selection and modal", () => {
		const { result } = setup();
		const id = result.current.project.workItems[0].id;
		act(() => {
			result.current.setSelectedItemId(id);
			result.current.setModalItemId(id);
		});
		act(() => result.current.deleteWorkItem(id));
		expect(result.current.selectedItemId).toBeNull();
		expect(result.current.modalItemId).toBeNull();
		expect(result.current.project.workItems).toHaveLength(0);
	});

	it("tags new items with the focused group", () => {
		const { result } = setup();
		const ws = result.current.project.workstreams[0];
		act(() => result.current.setFocusGroup("Alpha"));
		act(() => result.current.addWorkItem(ws.id, "In group"));
		expect(result.current.project.workItems.at(-1)?.group).toBe("Alpha");
	});

	it("setFocusGroup forces detail level and clears selection", () => {
		const { result } = setup();
		act(() => result.current.setSelectedItemId("x"));
		act(() => result.current.setViewLevel("projects"));
		expect(result.current.selectedItemId).toBeNull();
		act(() => result.current.setFocusGroup("Alpha"));
		expect(result.current.viewLevel).toBe("detail");
		expect(result.current.focusGroup).toBe("Alpha");
		act(() => result.current.setViewLevel("projects"));
		expect(result.current.focusGroup).toBeNull();
	});

	it("warns on unload only while dirty", () => {
		const { result } = setup();
		const fire = () => {
			const event = new Event("beforeunload", { cancelable: true });
			window.dispatchEvent(event);
			return event.defaultPrevented;
		};
		expect(fire()).toBe(false);
		act(() => result.current.addWorkstream("Two"));
		expect(fire()).toBe(true);
		act(() => result.current.markClean());
		expect(fire()).toBe(false);
	});
});
