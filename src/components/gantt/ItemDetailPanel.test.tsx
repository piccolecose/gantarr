import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { GanttProvider, useGantt } from "#/lib/gantt-context";
import { addDependency, addWorkItem, createProject } from "#/lib/gantt-store";
import ItemDetailPanel from "./ItemDetailPanel";

afterEach(cleanup);

let gantt: ReturnType<typeof useGantt>;
function Probe() {
	gantt = useGantt();
	return null;
}

function renderPanel() {
	let project = createProject("T");
	project = addWorkItem(project, project.workstreams[0].id, "Second");
	project = addDependency(
		project,
		project.workItems[0].id,
		project.workItems[1].id,
	);
	render(
		<GanttProvider initialProject={project}>
			<Probe />
			<ItemDetailPanel />
		</GanttProvider>,
	);
	return project;
}

describe("ItemDetailPanel", () => {
	it("renders nothing without a selection", () => {
		renderPanel();
		expect(screen.queryByText("Work Item")).toBeNull();
	});

	it("commits a renamed title on Enter", () => {
		const project = renderPanel();
		act(() => gantt.setSelectedItemId(project.workItems[0].id));
		const title = screen.getByLabelText("Title");
		fireEvent.change(title, { target: { value: "Renamed" } });
		fireEvent.keyDown(title, { key: "Enter" });
		expect(gantt.project.workItems[0].title).toBe("Renamed");
	});

	it("keeps the old title when the field is blanked", () => {
		const project = renderPanel();
		act(() => gantt.setSelectedItemId(project.workItems[0].id));
		const title = screen.getByLabelText("Title");
		fireEvent.change(title, { target: { value: "  " } });
		fireEvent.blur(title);
		expect(gantt.project.workItems[0].title).toBe("First task");
	});

	it("applies a category immediately and clears it with None", () => {
		const project = renderPanel();
		act(() => gantt.setSelectedItemId(project.workItems[0].id));
		fireEvent.click(screen.getByText("Design"));
		expect(gantt.project.workItems[0].legendEntryId).toBe(
			project.legend.find((l) => l.label === "Design")?.id,
		);
		fireEvent.click(screen.getByText("None"));
		expect(gantt.project.workItems[0].legendEntryId).toBeNull();
	});

	it("lists dependencies by direction and removes one", () => {
		const project = renderPanel();
		act(() => gantt.setSelectedItemId(project.workItems[0].id));
		expect(screen.getByText("this → Second")).toBeTruthy();
		const row = screen.getByText("this → Second").parentElement!;
		fireEvent.click(row.querySelector("button")!);
		expect(gantt.project.dependencies).toHaveLength(0);
	});

	it("deletes the item and closes the panel", () => {
		const project = renderPanel();
		act(() => gantt.setSelectedItemId(project.workItems[0].id));
		fireEvent.click(screen.getByText("Delete Item"));
		expect(gantt.project.workItems.map((w) => w.title)).toEqual(["Second"]);
		expect(screen.queryByText("Work Item")).toBeNull();
	});

	it("closes with the X button", () => {
		const project = renderPanel();
		act(() => gantt.setSelectedItemId(project.workItems[0].id));
		const close = screen.getByText("Work Item").nextElementSibling!;
		fireEvent.click(close);
		expect(gantt.selectedItemId).toBeNull();
	});
});
