// @ts-nocheck
/**
 * @file Priorities section — list of PriorityRow + new-priority form.
 * Owns the priorities query, the 3 priority mutations (create / update /
 * delete) and the orderedPriorities local state used to render the
 * reordered list before the server roundtrip lands.
 *
 * Optimistic + offline-aware: every mutation updates the cache first
 * and queues a write via offlineCache when offline or on recoverable
 * connection errors.
 */
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { apiClient } from "@/api/apiClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { COLOR_OPTIONS } from "@/lib/colors";
import { isOnline } from "@/lib/offlineCache";
import { PriorityOffline } from "@/lib/offlineEntityRegistry";
import { isRecoverableConnectionError } from "@/lib/network";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { useLabelChanges } from "@/hooks/useLabelChanges";
import PriorityRow from "./PriorityRow.jsx";
import { SettingsSection, settingsHint } from "./parts";

/** What "Bring back the usual ones" makes, for someone with none left. */
const USUAL = [
  { name: "High", color: "orange", order: 0 },
  { name: "Normal", color: "blue", order: 1 },
  { name: "Low", color: "green", order: 2 },
];

export default function PrioritiesSection() {
  const [newPriorityName, setNewPriorityName] = useState("");
  const [newPriorityColor, setNewPriorityColor] = useState("slate");
  const [orderedPriorities, setOrderedPriorities] = useState([]);
  const [editingPriorityId, setEditingPriorityId] = useState(null);
  const [said, setSaid] = useState("");
  const queryClient = useQueryClient();
  const changes = useLabelChanges();
  /** Deletions still on their way, so Undo waits for them. */
  const deleting = useRef(new Map());

  const { data: priorities = [], isSuccess } = useQuery({
    queryKey: ["priorities"],
    queryFn: () => apiClient.entities.Priority.list("order", 50),
  });

  // Keep orderedPriorities in sync with the query cache (covers both fetched and optimistic updates)
  useEffect(() => {
    setOrderedPriorities([...priorities].sort((a, b) => a.order - b.order));
  }, [priorities]);

  const invalidatePriorities = () => queryClient.invalidateQueries({ queryKey: ["priorities"] });

  const applyPriority = (fn) => {
    const current = queryClient.getQueryData(["priorities"]) || [];
    const updated = fn(current);
    queryClient.setQueryData(["priorities"], updated);
    return updated;
  };

  const createPriorityMutation = useMutation({
    mutationFn: async (data) => {
      // Random too: several can be made in the same millisecond ("Bring back …").
      const optimisticId = `offline_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const optimistic = { ...data, id: optimisticId, created_date: new Date().toISOString() };
      applyPriority((current) => [...current, optimistic]);
      if (isOnline()) {
        try {
          const result = await apiClient.entities.Priority.create(data);
          applyPriority((current) => current.map((p) => p.id === optimisticId ? { ...p, ...result } : p));
          return result;
        } catch (error) {
          if (isRecoverableConnectionError(error)) {
            PriorityOffline.queueMutation({ type: "create", data: { ...data, _offlineId: optimisticId } });
            return optimistic;
          }
          applyPriority((current) => current.filter((p) => p.id !== optimisticId));
          throw error;
        }
      } else {
        PriorityOffline.queueMutation({ type: "create", data: { ...data, _offlineId: optimisticId } });
        return optimistic;
      }
    },
  });

  const updatePriorityMutation = useMutation({
    mutationFn: async ({ id, data }) => {
      applyPriority((current) => current.map((p) => p.id === id ? { ...p, ...data } : p));
      if (isOnline()) {
        try {
          await apiClient.entities.Priority.update(id, data);
        } catch (error) {
          if (isRecoverableConnectionError(error)) {
            PriorityOffline.queueMutation({ type: "update", id, data });
            return;
          }
          invalidatePriorities();
        }
      } else {
        PriorityOffline.queueMutation({ type: "update", id, data });
      }
    },
  });

  const deletePriorityMutation = useMutation({
    mutationFn: async (id) => {
      applyPriority((current) => current.filter((p) => p.id !== id));
      if (String(id).startsWith("offline_")) {
        PriorityOffline.dequeueCreate(id);
        return;
      }
      if (isOnline()) {
        try {
          await apiClient.entities.Priority.delete(id);
        } catch (error) {
          if (isRecoverableConnectionError(error)) {
            PriorityOffline.queueMutation({ type: "delete", id });
            return;
          }
          invalidatePriorities();
        }
      } else {
        PriorityOffline.queueMutation({ type: "delete", id });
      }
    },
  });

  const sorted = orderedPriorities;

  const putBack = (priority) =>
    applyPriority((current) => [...current.filter((p) => p.id !== priority.id), priority]);

  /** Bring a deleted priority back, on the tasks and notes that had it. */
  const restore = async (priority, wearers) => {
    await deleting.current.get(priority.id);
    const pending = PriorityOffline.getPending();
    // Not sent yet: take the deletion back out of the queue, and nothing has changed.
    if (pending.some((m) => m.type === "delete" && m.id === priority.id)) {
      PriorityOffline.setPending(pending.filter((m) => !(m.type === "delete" && m.id === priority.id)));
      putBack(priority);
      return;
    }
    const { id, name, color, order } = priority;
    if (String(id).startsWith("offline_")) {
      PriorityOffline.queueMutation({ type: "create", data: { name, color, order, _offlineId: id } });
      putBack(priority);
      return;
    }
    // Gone from the server: it comes back under a new id, which only the server can give.
    try {
      const made = await apiClient.entities.Priority.create({ name, color, order });
      putBack(made);
      await changes.givePriority(wearers, made.id, id);
    } catch {
      showDeleteToast({ label: `“${name}” needs a connection to come back`, onUndo: () => restore(priority, wearers) });
    }
  };

  const removePriority = async (id) => {
    const priority = sorted.find((p) => p.id === id);
    if (!priority) return;
    let wearers = [];
    try {
      wearers = await changes.wearersOfPriority(id);
    } catch { /* the lists can't be read just now: it can still be deleted */ }
    deleting.current.set(id, deletePriorityMutation.mutateAsync(id).catch(() => {}));
    const had = wearers.filter((item) => item.kind === "tasks").length;
    showDeleteToast({
      label: had ? `“${priority.name}” deleted, ${had} task${had === 1 ? "" : "s"} had it` : `“${priority.name}” deleted`,
      onUndo: () => restore(priority, wearers),
    });
  };

  const bringBackUsual = () => {
    setSaid("");
    for (const data of USUAL) createPriorityMutation.mutate(data, { onError: () => setSaid("They couldn't all be added. Try again.") });
  };

  const addPriority = () => {
    if (!newPriorityName.trim()) return;
    const maxOrder = sorted.length > 0 ? Math.max(...sorted.map((p) => p.order)) + 1 : 0;
    createPriorityMutation.mutate({ name: newPriorityName.trim(), color: newPriorityColor, order: maxOrder });
    setNewPriorityName(""); setNewPriorityColor("slate");
  };

  const movePriority = (idx, dir) => {
    const reordered = [...sorted];
    const newIdx = idx + dir;
    if (newIdx < 0 || newIdx >= reordered.length) return;
    [reordered[idx], reordered[newIdx]] = [reordered[newIdx], reordered[idx]];
    setOrderedPriorities(reordered);
    reordered.forEach((p, i) => {
      updatePriorityMutation.mutate({ id: p.id, data: { order: i } });
    });
  };

  return (
    <SettingsSection label="Priorities" id="priorities" className="scroll-mt-24" footnote="Moving one changes the order tasks sort by priority.">
      <div className="ds-list">
        {sorted.length === 0 && isSuccess && (
          <div className="px-4 py-3">
            <Button variant="outline" size="sm" onClick={bringBackUsual}>Bring back High, Normal and Low</Button>
          </div>
        )}
        {sorted.map((p, idx) =>
          <PriorityRow
            key={p.id}
            p={p}
            idx={idx}
            total={sorted.length}
            isEditing={editingPriorityId === p.id}
            onStartEdit={() => setEditingPriorityId(p.id)}
            onStopEdit={() => setEditingPriorityId((current) => (current === p.id ? null : current))}
            onDelete={removePriority}
            onUpdate={(id, data) => updatePriorityMutation.mutate({ id, data })}
            onMoveUp={() => movePriority(idx, -1)}
            onMoveDown={() => movePriority(idx, 1)} />
        )}
      </div>

      <p role="status" className={cn(settingsHint, said && "mt-2")}>{said}</p>

      <div className="flex gap-2 mt-3">
        <Input
          placeholder="New priority name"
          value={newPriorityName}
          onChange={(e) => setNewPriorityName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addPriority()}
          aria-label="New priority name" />

        <Select value={newPriorityColor} onValueChange={setNewPriorityColor}>
          <SelectTrigger className="w-28 shrink-0" aria-label="New priority colour">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {COLOR_OPTIONS.map((c) =>
              <SelectItem key={c.value} value={c.value}>
                <span className="flex items-center gap-2">
                  <span className={cn("w-2.5 h-2.5 rounded-full", c.class)} />{c.label}
                </span>
              </SelectItem>
            )}
          </SelectContent>
        </Select>
        <Button aria-label="Add priority" onClick={addPriority} variant="outline" className="h-9 w-9 px-0 shrink-0">
          <Plus className="w-4 h-4" />
        </Button>
      </div>
    </SettingsSection>
  );
}
