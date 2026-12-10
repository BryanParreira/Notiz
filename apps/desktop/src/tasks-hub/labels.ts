import { useLingui } from "@lingui/react/macro";
import { useMemo } from "react";

import type {
  DueBucket,
  GroupBy,
  SortBy,
  TaskPriority,
  TaskScope,
  TaskStatus,
} from "./model";

export function useTaskLabels() {
  const { t } = useLingui();
  return useMemo(
    () => ({
      due: {
        overdue: t`Overdue`,
        today: t`Today`,
        tomorrow: t`Tomorrow`,
        this_week: t`This week`,
        later: t`Later`,
        none: t`No date`,
      } satisfies Record<DueBucket, string>,
      status: {
        todo: t`To do`,
        in_progress: t`In progress`,
        done: t`Done`,
      } satisfies Record<TaskStatus, string>,
      priority: {
        urgent: t`Urgent`,
        high: t`High`,
        medium: t`Medium`,
        low: t`Low`,
        "": t`No priority`,
      } satisfies Record<TaskPriority, string>,
      groupBy: {
        due: t`Due date`,
        note: t`Note`,
        priority: t`Priority`,
        status: t`Status`,
        none: t`No grouping`,
      } satisfies Record<GroupBy, string>,
      sortBy: {
        due: t`Due date`,
        priority: t`Priority`,
        title: t`Name`,
        note: t`Note`,
      } satisfies Record<SortBy, string>,
      scope: {
        today: t`Today`,
        upcoming: t`Upcoming`,
        overdue: t`Overdue`,
        no_date: t`No date`,
        all: t`My tasks`,
        everything: t`All tasks`,
        done: t`Completed`,
      } satisfies Record<TaskScope, string>,
    }),
    [t],
  );
}

export const PRIORITY_DOT: Record<TaskPriority, string> = {
  urgent: "bg-red-500",
  high: "bg-orange-500",
  medium: "bg-amber-400",
  low: "bg-sky-400",
  "": "bg-transparent",
};
