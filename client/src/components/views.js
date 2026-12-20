// The four views in the sidebar / mobile tab bar.

import { AlarmClock, CircleCheck, Layers, ListTodo } from "lucide-react";

export const VIEWS = [
  { id: "todo", label: "To do", icon: ListTodo },
  { id: "done", label: "Done", icon: CircleCheck },
  { id: "all", label: "All", icon: Layers },
  { id: "snoozed", label: "Snoozed", icon: AlarmClock },
];
