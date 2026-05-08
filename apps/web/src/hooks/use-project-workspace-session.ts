import { useMemo } from "react"
import { useQuery } from "@tanstack/react-query"
import { createProjectSession, getProject, listProjectFiles } from "@/lib/api/control-plane-client"
import { getBrowserClientId } from "@/lib/browser-client-id"

export function useProjectWorkspaceSession(projectId: string) {
  const browserClientId = useMemo(() => getBrowserClientId(), [])
  const localWorkspaceRoot = import.meta.env.VITE_AGENT_WORKSPACE_ROOT as string | undefined

  const projectQuery = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => getProject(projectId),
    enabled: projectId.length > 0,
  })

  const sessionQuery = useQuery({
    queryKey: ["project-session", projectId, browserClientId],
    queryFn: () =>
      createProjectSession(projectId, {
        browserClientId,
        workspacePath: localWorkspaceRoot ? `${localWorkspaceRoot.replace(/\/$/, "")}/${projectId}` : undefined,
      }),
    enabled: projectId.length > 0,
    retry: false,
  })

  const filesQuery = useQuery({
    queryKey: ["project-files", projectId],
    queryFn: () => listProjectFiles(projectId),
    enabled: sessionQuery.isSuccess,
  })

  return {
    projectQuery,
    sessionQuery,
    filesQuery,
  }
}
