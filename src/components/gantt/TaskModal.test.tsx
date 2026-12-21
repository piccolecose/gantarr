import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { GanttProvider, useGantt } from "#/lib/gantt-context";
import { addWorkstream, createProject } from "#/lib/gantt-store";
import TaskModal from "./TaskModal";

afterEach(cleanup);

let gantt: ReturnType<typeof useGantt>;
function Probe() {
	gantt = useGantt();
	return null;
}

function renderModal() {
	const project = addWorkstream(createProject("T"), "Second");
	render(
		<GanttProvider initialProject={project}>
			<Probe />
			<TaskModal />
		</GanttProvider>,
	);
	return project.workItems[0];
}

describe("TaskModal", () => {
	it("renders nothing while no item is open", () => {
		renderModal();
		expect(screen.queryByText("Edit Task")).toBeNull();
	});

	it("saves edited fields and closes", () => {
		const item = renderModal();
		act(() => gantt.setModalItemId(item.id));
		fireEvent.change(screen.getByLabelText("Title"), {
			target: { value: "  Renamed  " },
		});
		fireEvent.change(screen.getByLabelText("Engineers"), {
			target: { value: "2" },
		});
		fireEvent.change(screen.getByLabelText("Project"), {
			target: { value: "Alpha" },
		});
		fireEvent.click(screen.getByText("Save"));
		const saved = gantt.project.workItems[0];
		expect(saved).toMatchObject({
			title: "Renamed",
			people: 2,
			group: "Alpha",
		});
		expect(gantt.modalItemId).toBeNull();
	});

	it("does not save a blank title", () => {
		const item = renderModal();
		act(() => gantt.setModalItemId(item.id));
		fireEvent.change(screen.getByLabelText("Title"), {
			target: { value: " " },
		});
		fireEvent.click(screen.getByText("Save"));
		expect(gantt.project.workItems[0].title).toBe(item.title);
		expect(gantt.modalItemId).toBe(item.id);
	});

	it("pushes the end date out when the start moves past it", () => {
		const item = renderModal();
		act(() => gantt.setModalItemId(item.id));
		fireEvent.change(screen.getByLabelText("Start date"), {
			target: { value: "2099-01-01" },
		});
		expect((screen.getByLabelText("End date") as HTMLInputElement).value).toBe(
			"2099-01-01",
		);
	});

	it("moves the task to another workstream and picks a category", () => {
		const item = renderModal();
		act(() => gantt.setModalItemId(item.id));
		const second = gantt.project.workstreams[1];
		fireEvent.change(screen.getByLabelText("Workstream"), {
			target: { value: second.id },
		});
		fireEvent.click(screen.getByText("QA"));
		fireEvent.click(screen.getByText("Save"));
		const saved = gantt.project.workItems[0];
		expect(saved.workstreamId).toBe(second.id);
		expect(saved.legendEntryId).toBe(
			gantt.project.legend.find((l) => l.label === "QA")?.id,
		);
	});

	it("deletes the task", () => {
		const item = renderModal();
		act(() => gantt.setModalItemId(item.id));
		fireEvent.click(screen.getByText("Delete"));
		expect(gantt.project.workItems).toHaveLength(0);
		expect(gantt.modalItemId).toBeNull();
	});
});
