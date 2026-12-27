"use client";

import { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  Lock,
  Pencil,
  Trash2,
} from "lucide-react";
import { CategoryIconBadge } from "@/components/categories/CategoryIconBadge";

export interface SortableCategoryItem {
  id: string;
  name: string;
  type: "expense" | "income";
  is_default: boolean;
  icon?: string | null;
}

interface SortableCategoryListProps {
  items: SortableCategoryItem[];
  onReorder: (nextIds: string[]) => void;
  onEdit: (item: SortableCategoryItem) => void;
  onDelete: (id: string) => void;
}

interface ActiveDragState {
  itemEl: HTMLLIElement;
  rows: HTMLLIElement[];
  from: number;
  to: number;
  startY: number;
  step: number;
  itemId: string;
}

export function SortableCategoryList({
  items,
  onReorder,
  onEdit,
  onDelete,
}: SortableCategoryListProps) {
  const listRef = useRef<HTMLUListElement | null>(null);
  const dragRef = useRef<ActiveDragState | null>(null);
  const pendingTimerRef = useRef<number | null>(null);
  const pendingCommitRef = useRef<(() => void) | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const commitPending = () => {
    if (pendingTimerRef.current !== null) {
      window.clearTimeout(pendingTimerRef.current);
      pendingTimerRef.current = null;
    }
    if (pendingCommitRef.current) {
      const fn = pendingCommitRef.current;
      pendingCommitRef.current = null;
      fn();
    }
  };

  const getStepHeight = (list: HTMLUListElement): number => {
    const firstRow = list.querySelector("li");
    if (!firstRow) return 68;
    const gap = parseFloat(getComputedStyle(list).rowGap) || 8;
    return firstRow.getBoundingClientRect().height + gap;
  };

  const handlePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    item: SortableCategoryItem
  ) => {
    if (e.button !== 0 || items.length < 2) return;
    const list = listRef.current;
    const itemEl = e.currentTarget.closest("li");
    if (!list || !(itemEl instanceof HTMLLIElement)) return;

    commitPending();
    e.preventDefault();

    const rows = Array.from(list.children).filter(
      (child): child is HTMLLIElement => child instanceof HTMLLIElement
    );
    const from = rows.indexOf(itemEl);
    if (from < 0) return;

    dragRef.current = {
      itemEl,
      rows,
      from,
      to: from,
      startY: e.clientY,
      step: getStepHeight(list),
      itemId: item.id,
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Bỏ qua nếu trình duyệt không hỗ trợ capture
    }

    itemEl.classList.add("is-dragging");
    itemEl.style.setProperty("--dy", "0px");
    setDraggingId(item.id);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag) return;

    const dy = e.clientY - drag.startY;
    drag.itemEl.style.setProperty("--dy", `${dy}px`);

    const nextTo = Math.max(
      0,
      Math.min(drag.rows.length - 1, drag.from + Math.round(dy / drag.step))
    );
    if (nextTo === drag.to) return;
    drag.to = nextTo;

    drag.rows.forEach((row, i) => {
      if (row === drag.itemEl) return;
      let shift = 0;
      if (drag.from < nextTo && i > drag.from && i <= nextTo) {
        shift = -drag.step;
      } else if (drag.from > nextTo && i >= nextTo && i < drag.from) {
        shift = drag.step;
      }
      row.style.transform = `translateY(${shift}px)`;
    });
  };

  const finishDrag = () => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    setDraggingId(null);

    const list = listRef.current;
    const restOffset = (drag.to - drag.from) * drag.step;
    drag.itemEl.classList.remove("is-dragging");
    drag.itemEl.style.setProperty("--rest", `${restOffset}px`);
    drag.itemEl.classList.add("is-settling");

    const dropMs =
      parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue("--reorder-drop")
      ) || 260;

    const run = () => {
      pendingTimerRef.current = null;
      pendingCommitRef.current = null;

      drag.rows.forEach((row) => {
        row.style.transition = "none";
        row.style.transform = "";
        row.style.removeProperty("--dy");
        row.style.removeProperty("--rest");
      });
      drag.itemEl.classList.remove("is-settling");
      if (list) void list.offsetHeight;
      drag.rows.forEach((row) => {
        row.style.transition = "";
      });

      if (drag.to !== drag.from) {
        const nextOrder = items.map((x) => x.id);
        const [moved] = nextOrder.splice(drag.from, 1);
        nextOrder.splice(drag.to, 0, moved);
        onReorder(nextOrder);
      }
    };

    pendingCommitRef.current = run;
    pendingTimerRef.current = window.setTimeout(run, dropMs);
  };

  const moveByKeyboard = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const nextOrder = items.map((x) => x.id);
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(target, 0, moved);
    onReorder(nextOrder);
  };

  return (
    <ul ref={listRef} className="t-reorder" aria-label="Danh sách danh mục có thể kéo thả">
      {items.map((cat, idx) => {
        const isDragging = draggingId === cat.id;
        return (
          <li
            key={cat.id}
            className={`t-reorder-item flex items-center justify-between gap-2 rounded-2xl border bg-white px-3 py-2.5 shadow-xs ${
              isDragging ? "border-teal-400" : "border-slate-200/90"
            }`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <button
                type="button"
                aria-label={`Kéo thả sắp xếp ${cat.name}`}
                title="Giữ và kéo để đổi thứ tự"
                onPointerDown={(e) => handlePointerDown(e, cat)}
                onPointerMove={handlePointerMove}
                onPointerUp={finishDrag}
                onPointerCancel={finishDrag}
                className="t-reorder-handle flex h-9 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-teal-700"
              >
                <GripVertical className="h-4.5 w-4.5" />
              </button>

              <CategoryIconBadge
                icon={cat.icon}
                categoryName={cat.name}
                categoryType={cat.type}
                size="md"
              />

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900">
                  {cat.name}
                </p>
                <div className="mt-0.5 flex items-center gap-1.5">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      cat.type === "income"
                        ? "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200"
                        : "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200"
                    }`}
                  >
                    {cat.type === "income" ? "Thu" : "Chi"}
                  </span>
                  {cat.is_default ? (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-slate-400">
                      <Lock className="h-2.5 w-2.5" />
                      Mặc định
                    </span>
                  ) : (
                    <span className="text-[10px] font-medium text-teal-700">
                      Cá nhân
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <div className="hidden flex-col sm:flex">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveByKeyboard(idx, -1)}
                  aria-label={`Đưa ${cat.name} lên`}
                  className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                >
                  <ArrowUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={idx === items.length - 1}
                  onClick={() => moveByKeyboard(idx, 1)}
                  aria-label={`Đưa ${cat.name} xuống`}
                  className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                >
                  <ArrowDown className="h-3 w-3" />
                </button>
              </div>

              {!cat.is_default && (
                <>
                  <button
                    type="button"
                    onClick={() => onEdit(cat)}
                    aria-label={`Sửa danh mục ${cat.name}`}
                    className="t-press flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-teal-700"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  {confirmDeleteId === cat.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteId(null);
                        onDelete(cat.id);
                      }}
                      className="t-press rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-700"
                    >
                      Xóa?
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(cat.id)}
                      aria-label={`Xóa danh mục ${cat.name}`}
                      className="t-press flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
