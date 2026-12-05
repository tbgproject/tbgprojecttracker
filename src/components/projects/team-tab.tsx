"use client";

import { useState } from "react";
import { Loader2, Trash2, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/layout/empty-state";
import { UserAvatar } from "@/components/users/user-avatar";
import { UserPicker } from "@/components/users/user-picker";
import { api, errorMessage } from "@/lib/api/client";
import { useProjectTasks } from "@/lib/hooks/use-firestore";
import { useDirectory } from "@/lib/hooks/use-user-directory";
import type { ProjectRole } from "@/lib/types";
import { useProject } from "./project-context";

const ROLE_LABEL: Record<ProjectRole, string> = {
  manager: "Manager",
  member: "Member",
  viewer: "Viewer",
};
const ROLES = Object.keys(ROLE_LABEL) as ProjectRole[];

export function TeamTab() {
  const { project, phases, canDo } = useProject();
  const dir = useDirectory();
  const canManage = canDo("team", "manage");
  const tasks = useProjectTasks(canDo("tasks", "view") ? project.id : null);
  const load = (uid: string) => {
    const mine = tasks.data.filter((t) => t.assigneeIds.includes(uid));
    return {
      open: mine.filter((t) => t.status !== "done").length,
      done: mine.filter((t) => t.status === "done").length,
    };
  };
  const [adding, setAdding] = useState<string | null>(null);
  const [addRole, setAddRole] = useState<ProjectRole>("member");
  const [busy, setBusy] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  if (!canDo("team", "view"))
    return <EmptyState icon={Users} title="You don't have access to the team" />;

  async function add() {
    if (!adding) return;
    setBusy("add");
    try {
      await api(`/api/projects/${project.id}/members`, { body: { uid: adding, role: addRole } });
      toast.success(`${dir.name(adding)} added.`);
      setAdding(null);
      setAddRole("member");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function changeRole(uid: string, role: ProjectRole) {
    setBusy(uid);
    try {
      await api(`/api/projects/${project.id}/members`, { body: { uid, role } });
      toast.success(`${dir.name(uid)} is now ${ROLE_LABEL[role]}.`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function remove(uid: string) {
    setBusy(uid);
    try {
      await api(`/api/projects/${project.id}/members/${uid}`, { method: "DELETE" });
      toast.success(`${dir.name(uid)} removed from the team.`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
      setRemoving(null);
    }
  }

  const members = [...project.memberIds].sort((a, b) => {
    const r = ROLES.indexOf(project.memberRoles[a]) - ROLES.indexOf(project.memberRoles[b]);
    return r || dir.name(a).localeCompare(dir.name(b));
  });

  return (
    <div className="space-y-6">
      {canManage && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Add a member</CardTitle>
            <CardDescription>
              They&apos;ll get a notification and can see the project straight away.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 sm:flex-row">
            <UserPicker
              value={adding}
              onChange={setAdding}
              exclude={project.memberIds}
              placeholder="Choose a person…"
              className="sm:max-w-sm"
            />
            <Select value={addRole} onValueChange={(v) => setAddRole(v as ProjectRole)}>
              <SelectTrigger className="sm:w-36" aria-label="Project role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button onClick={add} disabled={!adding || busy === "add"}>
              {busy === "add" ? <Loader2 className="animate-spin" /> : <UserPlus />} Add
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Team · {members.length}</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="divide-y">
            {members.map((uid) => {
              const u = dir.byId.get(uid);
              const role = project.memberRoles[uid];
              const owns = phases.filter((p) => p.ownerId === uid);
              const isPm = uid === project.managerId;
              return (
                <li key={uid} className="flex flex-wrap items-center gap-3 py-3">
                  <UserAvatar name={u?.fullName} color={u?.avatarColor} src={u?.photoURL} />
                  <div className="min-w-40 flex-1">
                    <p className="flex items-center gap-2 text-sm font-medium">
                      {u?.fullName ?? "Unknown user"}
                      {isPm && <Badge variant="secondary">Project manager</Badge>}
                      {u?.status === "disabled" && <Badge variant="outline">Disabled</Badge>}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {[u?.designation, u?.department].filter(Boolean).join(" · ") || u?.email}
                    </p>
                  </div>
                  <div className="text-muted-foreground min-w-40 text-xs">
                    {owns.length ? (
                      <>
                        Owns{" "}
                        <span className="text-foreground">
                          {owns.map((p) => p.name).join(", ")}
                        </span>
                      </>
                    ) : (
                      "No phases owned"
                    )}
                  </div>
                  {canDo("tasks", "view") && (
                    <div className="w-28 text-xs tabular-nums">
                      <span className="font-medium">{load(uid).open}</span> open ·{" "}
                      <span className="text-muted-foreground">{load(uid).done} done</span>
                    </div>
                  )}
                  {canManage && !isPm ? (
                    <Select
                      value={role}
                      onValueChange={(v) => changeRole(uid, v as ProjectRole)}
                      disabled={busy === uid}
                    >
                      <SelectTrigger
                        size="sm"
                        className="w-28"
                        aria-label={`Role for ${u?.fullName}`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ROLES.map((r) => (
                          <SelectItem key={r} value={r}>
                            {ROLE_LABEL[r]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Badge variant="outline" className="w-28 justify-center font-normal">
                      {ROLE_LABEL[role]}
                    </Badge>
                  )}
                  {canManage && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove ${u?.fullName}`}
                      disabled={isPm || busy === uid}
                      title={isPm ? "Change the project manager first" : undefined}
                      onClick={() => setRemoving(uid)}
                    >
                      <Trash2 />
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>

      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remove {removing ? dir.name(removing) : ""} from the team?
            </AlertDialogTitle>
            <AlertDialogDescription>
              They lose access to this project (unless their role lets them see all projects). Their
              history is kept, and any phases they own will have no owner.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-white"
              onClick={(e) => {
                e.preventDefault();
                if (removing) void remove(removing);
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
