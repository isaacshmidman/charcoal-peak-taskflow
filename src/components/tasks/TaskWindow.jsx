/**
 * @file The task form over whatever page is open. Anything can ask for it
 * (lib/task-window.js): the big search, "New task" from Settings, a
 * message's Try again. Mounted once, in Layout; closing it leaves you
 * where you were.
 */
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/api/apiClient";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { useTaskDialogs } from "@/components/tasks/useTaskDialogs";
import { onTaskRequest } from "@/lib/task-window";

const NO_TASKS = [];

export default function TaskWindow() {
  const [request, setRequest] = useState(null);
  const { data, isFetching } = useQuery({
    queryKey: ["tasks"],
    queryFn: () => apiClient.entities.Task.list("-created_date", 5000),
  });
  const tasks = data || NO_TASKS;
  const ui = useTaskDialogs(tasks);

  useEffect(() => onTaskRequest(setRequest), []);

  useEffect(() => {
    if (!request) return;
    if (request.kind === "new") {
      ui.openNew(request.draft);
    } else {
      const task = tasks.find((one) => one.id === request.id);
      if (task) ui.edit(task);
      // Not in the list yet: wait for the one on its way.
      else if (!data || isFetching) return;
      else showDeleteToast({ label: "That task isn't here any more" });
    }
    setRequest(null);
    // Asked once per request; `ui` is new on every draw.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request, data, isFetching]);

  return ui.dialogs;
}
