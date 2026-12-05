"use client";

import { useMemo, useState } from "react";
import { History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ActivityFeed } from "@/components/activity/activity-feed";
import { EmptyState } from "@/components/layout/empty-state";
import { useProjectActivity } from "@/lib/hooks/use-firestore";
import { useDirectory } from "@/lib/hooks/use-user-directory";
import { useProject } from "./project-context";

const ALL = "__all";
const TYPES: Record<string, string> = {
  project: "Project",
  phase: "Phases",
  timeline: "Timeline",
  member: "Team",
  task: "Tasks",
  update: "Work updates",
  issue: "Issues",
};

export function ActivityTab() {
  const { project, canDo } = useProject();
  const dir = useDirectory();
  const [max, setMax] = useState(50);
  const [type, setType] = useState(ALL);
  const [actor, setActor] = useState(ALL);
  const activity = useProjectActivity(canDo("activity", "view") ? project.id : null, max);

  const items = useMemo(
    () =>
      activity.data.filter(
        (a) => (type === ALL || a.entityType === type) && (actor === ALL || a.actorId === actor),
      ),
    [activity.data, type, actor],
  );
  const actors = Array.from(new Set(activity.data.map((a) => a.actorId)));

  if (!canDo("activity", "view")) {
    return <EmptyState icon={History} title="You don't have access to the activity log" />;
  }
  return (
    <Card>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Select value={type} onValueChange={setType}>
            <SelectTrigger size="sm" className="min-w-36" aria-label="Type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All types</SelectItem>
              {Object.entries(TYPES).map(([k, v]) => (
                <SelectItem key={k} value={k}>
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={actor} onValueChange={setActor}>
            <SelectTrigger size="sm" className="min-w-36" aria-label="Person">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Everyone</SelectItem>
              {actors.map((u) => (
                <SelectItem key={u} value={u}>
                  {dir.name(u)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <ActivityFeed
          items={items}
          loading={activity.loading}
          error={activity.error}
          groupByDay
          emptyText="Nothing matches these filters."
        />
        {activity.data.length >= max && (
          <div className="flex justify-center">
            <Button variant="outline" size="sm" onClick={() => setMax((m) => m + 50)}>
              Load more
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
