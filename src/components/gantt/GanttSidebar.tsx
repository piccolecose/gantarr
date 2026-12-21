import { GripVertical, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Input } from "#/components/ui/input";
import { getContrastText } from "#/lib/colors";
import { useGantt } from "#/lib/gantt-context";
import { buildLayout } from "#/lib/gantt-layout";

const ROW_HEIGHT = 44;
const HEADER_HEIGHT = 48;

export default function GanttSidebar() {
	const {
		project,
		addWorkstream,
		updateWorkstream,
		deleteWorkstream,
		addWorkItem,
		setProject,
		viewportDateRef,
		displayProject,
		viewLevel,
		focusGroup,
	} = useGantt();

	const [editingId, setEditingId] = useState<string | null>(null);
	const [editValue, setEditValue] = useState("");
	const inputRef = useRef<HTMLInputElement>(null);

	// Drag-to-reorder state
	const [dragWsId, setDragWsId] = useState<string | null>(null);
	const [dropTargetIdx, setDropTargetIdx] = useState<number | null>(null);
	const viewportRef = useRef<HTMLDivElement>(null);
	const containerRef = useRef<HTMLDivElement>(null);
	const [padBottom, setPadBottom] = useState(0);
	const bandRectsRef = useRef<{ id: string; top: number; height: number }[]>(
		[],
	);

	useEffect(() => {
		if (editingId && inputRef.current) {
			inputRef.current.focus();
			inputRef.current.select();
		}
	}, [editingId]);

	// The chart owns vertical scrolling; keep the sidebar body locked to it
	// so rows and workstream bands never drift apart. Bottom padding makes
	// the two scroll ranges equal (legend panel + scrollbar shrink the chart
	// viewport but not the sidebar's).
	useEffect(() => {
		const body = viewportRef.current;
		const chart = body
			?.closest("[data-gantt-body]")
			?.querySelector<HTMLElement>("[data-gantt-scroll]");
		if (!body || !chart) return;
		const sync = () => {
			body.scrollTop = chart.scrollTop;
		};
		const measure = () => {
			setPadBottom(
				Math.max(0, body.clientHeight + HEADER_HEIGHT - chart.clientHeight),
			);
			sync();
		};
		chart.addEventListener("scroll", sync);
		const ro = new ResizeObserver(measure);
		ro.observe(body);
		ro.observe(chart);
		measure();
		return () => {
			chart.removeEventListener("scroll", sync);
			ro.disconnect();
		};
	}, []);

	// Rows follow what the chart is drawing, which may be rolled up or
	// drilled into a single project.
	const layout = buildLayout(displayProject);
	const sortedWs = [...project.workstreams].sort((a, b) => a.order - b.order);
	// Reordering maps band positions back onto every workstream, so it only
	// works while every workstream is on screen (not drilled into one
	// project). Adding tasks is for the task-level view.
	const canReorder =
		displayProject.workstreams.length === project.workstreams.length;
	const canAddTasks = viewLevel === "detail";

	const startEdit = (id: string, currentLabel: string) => {
		setEditingId(id);
		setEditValue(currentLabel);
	};

	const commitEdit = () => {
		if (editingId && editValue.trim()) {
			updateWorkstream(editingId, { label: editValue.trim() });
		}
		setEditingId(null);
	};

	const handleDelete = (wsId: string, label: string) => {
		const taskCount = project.workItems.filter(
			(wi) => wi.workstreamId === wsId,
		).length;
		const msg =
			taskCount > 0
				? `Delete "${label}" and its ${taskCount} task${taskCount > 1 ? "s" : ""}?`
				: `Delete "${label}"?`;
		if (window.confirm(msg)) {
			deleteWorkstream(wsId);
		}
	};

	// --- Drag-to-reorder handlers ---

	const handleGripMouseDown = useCallback(
		(e: React.MouseEvent, wsId: string) => {
			e.preventDefault();
			e.stopPropagation();

			if (containerRef.current) {
				const containerRect = containerRef.current.getBoundingClientRect();
				bandRectsRef.current = layout.bands.map((band) => ({
					id: band.workstreamId,
					top: containerRect.top + band.startRow * ROW_HEIGHT,
					height: band.span * ROW_HEIGHT,
				}));
			}
			setDragWsId(wsId);
		},
		[layout.bands],
	);

	const handleMouseMove = useCallback(
		(e: React.MouseEvent) => {
			if (!dragWsId) return;
			const mouseY = e.clientY;
			const bands = bandRectsRef.current;

			let targetIdx: number | null = null;
			for (let i = 0; i < bands.length; i++) {
				const mid = bands[i].top + bands[i].height / 2;
				if (mouseY < mid) {
					targetIdx = i;
					break;
				}
			}
			if (targetIdx === null) targetIdx = bands.length;

			const dragIdx = sortedWs.findIndex((ws) => ws.id === dragWsId);
			if (targetIdx === dragIdx || targetIdx === dragIdx + 1) {
				setDropTargetIdx(null);
			} else {
				setDropTargetIdx(targetIdx);
			}
		},
		[dragWsId, sortedWs],
	);

	const handleMouseUp = useCallback(() => {
		if (dragWsId && dropTargetIdx !== null) {
			const dragIdx = sortedWs.findIndex((ws) => ws.id === dragWsId);
			if (dragIdx !== -1) {
				const reordered = [...sortedWs];
				const [moved] = reordered.splice(dragIdx, 1);
				const insertAt =
					dropTargetIdx > dragIdx ? dropTargetIdx - 1 : dropTargetIdx;
				reordered.splice(insertAt, 0, moved);

				const updated = {
					...project,
					workstreams: reordered.map((ws, i) => ({ ...ws, order: i })),
					updatedAt: new Date().toISOString(),
				};
				setProject(updated);
			}
		}
		setDragWsId(null);
		setDropTargetIdx(null);
	}, [dragWsId, dropTargetIdx, sortedWs, project, setProject]);

	const getDropIndicatorTop = (): number | null => {
		if (dropTargetIdx === null) return null;
		if (dropTargetIdx >= layout.bands.length) {
			const lastBand = layout.bands[layout.bands.length - 1];
			return (lastBand.startRow + lastBand.span) * ROW_HEIGHT;
		}
		return layout.bands[dropTargetIdx].startRow * ROW_HEIGHT;
	};

	const dropIndicatorTop = getDropIndicatorTop();

	return (
		<div
			className="flex w-52 flex-shrink-0 flex-col border-r border-border bg-card"
			onMouseMove={handleMouseMove}
			onMouseUp={handleMouseUp}
			onMouseLeave={handleMouseUp}
		>
			{/* Header */}
			<div
				className="flex items-center border-b border-border px-3 font-display text-[11px] font-bold uppercase tracking-widest text-muted-foreground"
				style={{ height: HEADER_HEIGHT }}
			>
				Workstreams
			</div>

			<div
				ref={viewportRef}
				className="min-h-0 flex-1 overflow-hidden"
				onWheel={(e) => {
					const chart = viewportRef.current
						?.closest("[data-gantt-body]")
						?.querySelector<HTMLElement>("[data-gantt-scroll]");
					chart?.scrollBy({ top: e.deltaY });
				}}
			>
				<div
					ref={containerRef}
					className="relative"
					style={{
						height: Math.max(layout.totalRows, 1) * ROW_HEIGHT + 40 + padBottom,
					}}
				>
					{/* Workstream bands */}
					{layout.bands.map((band, bandIdx) => {
						const ws = project.workstreams.find(
							(w) => w.id === band.workstreamId,
						);
						if (!ws) return null;
						const top = band.startRow * ROW_HEIGHT;
						const height = band.span * ROW_HEIGHT;
						const isDragging = dragWsId === ws.id;

						return (
							<div
								key={ws.id}
								data-export-ink="true"
								className={`group absolute left-0 right-0 flex overflow-hidden ${isDragging ? "opacity-40" : ""}`}
								style={{
									top,
									height,
									backgroundColor: ws.color,
									borderBottom:
										bandIdx < layout.bands.length - 1
											? "2px solid rgba(0,0,0,0.15)"
											: undefined,
								}}
							>
								{/* Grip handle — narrow left column spanning
							    the full band height so the label next to
							    it gets the full vertical space. */}
								<div
									data-no-export="true"
									className={`flex w-5 flex-shrink-0 ${canReorder ? "cursor-grab" : "pointer-events-none opacity-0"} items-center justify-center text-white/60 transition-colors hover:bg-white/15 hover:text-white active:cursor-grabbing`}
									onMouseDown={(e) => handleGripMouseDown(e, ws.id)}
									title="Drag to reorder"
								>
									<GripVertical className="h-3.5 w-3.5" />
								</div>

								{/* Label area — click to edit. Fills the whole
							    band height, so a two-line workstream name
							    fits even in single-lane bands without the
							    old "top bar" eating 20px. */}
								<div
									className="flex min-w-0 flex-1 cursor-text items-center pr-2"
									onClick={() => startEdit(ws.id, ws.label)}
									title={ws.label}
								>
									{editingId === ws.id ? (
										<Input
											ref={inputRef}
											value={editValue}
											onChange={(e) => setEditValue(e.target.value)}
											onBlur={commitEdit}
											onClick={(e) => e.stopPropagation()}
											onKeyDown={(e) => {
												if (e.key === "Enter") commitEdit();
												if (e.key === "Escape") setEditingId(null);
											}}
											className="h-7 bg-white/90 text-sm text-gray-900"
										/>
									) : (
										<span
											data-export-clip="wrap"
											className="line-clamp-2 select-none font-display text-[13px] font-bold leading-tight tracking-tight"
											// Light bands (yellows, sky blues) turned the
											// white label to mush — follow the band colour.
											style={{
												color: getContrastText(ws.color),
												textShadow:
													getContrastText(ws.color) === "#ffffff"
														? "0 1px 2px rgba(0,0,0,0.2)"
														: undefined,
											}}
										>
											{ws.label}
										</span>
									)}
								</div>

								{/* Actions — absolute top-right overlay, only
							    visible on hover so they don't compete
							    with the label for width. */}
								<div
									data-no-export="true"
									className="pointer-events-none absolute right-1 top-1 flex items-center gap-0.5 opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100"
								>
									{canAddTasks && (
										<button
											type="button"
											onClick={(e) => {
												e.stopPropagation();
												// Append on a fresh row so the new
												// task doesn't land on top of one
												// whose lane was frozen by a drag.
												// Empty workstreams have band.span=1
												// but zero real tasks, so drop back
												// to lane 0 in that case.
												const hasTasks = displayProject.workItems.some(
													(wi) => wi.workstreamId === ws.id,
												);
												// Drilled into a project, rows don't match the
												// full chart, so let the packer place it.
												const lane =
													focusGroup !== null
														? undefined
														: hasTasks
															? band.span
															: 0;
												// Start the task near the left of the
												// current viewport so it lands where
												// the user is looking, not at today.
												const start = viewportDateRef.current ?? undefined;
												addWorkItem(
													ws.id,
													"New Task",
													start,
													undefined,
													undefined,
													lane,
												);
											}}
											className="flex items-center gap-0.5 rounded bg-white/25 px-1.5 py-0.5 text-[10px] font-medium text-white shadow-sm hover:bg-white/35"
											title="Add task"
										>
											<Plus className="h-3 w-3" />
											Task
										</button>
									)}
									<button
										type="button"
										onClick={(e) => {
											e.stopPropagation();
											handleDelete(ws.id, ws.label);
										}}
										className="rounded bg-white/25 p-0.5 text-white shadow-sm hover:bg-red-500/60"
										title="Delete workstream"
									>
										<Trash2 className="h-3 w-3" />
									</button>
								</div>
							</div>
						);
					})}

					{/* Drop indicator line */}
					{dragWsId && dropIndicatorTop !== null && (
						<div
							className="pointer-events-none absolute left-0 right-0 z-30"
							style={{ top: dropIndicatorTop - 2 }}
						>
							<div className="h-1 rounded-full bg-white shadow-[0_0_6px_rgba(0,0,0,0.5)]" />
						</div>
					)}

					{/* + Workstream button below the last band */}
					<button
						type="button"
						data-no-export="true"
						onClick={() => addWorkstream("New Workstream")}
						className="absolute left-0 right-0 flex items-center justify-center gap-1.5 border-t border-dashed border-border py-2.5 font-display text-[11px] font-semibold tracking-tight text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
						style={{ top: layout.totalRows * ROW_HEIGHT }}
					>
						<Plus className="h-3.5 w-3.5" />
						Workstream
					</button>
				</div>
			</div>
		</div>
	);
}

export { HEADER_HEIGHT, ROW_HEIGHT };
