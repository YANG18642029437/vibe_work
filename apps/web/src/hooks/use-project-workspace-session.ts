import { useMutation, useQuery } from "@tanstack/react-query"
import { createProjectSession, getProject, listProjectFiles } from "@/lib/api/control-plane-client"
import { getBrowserClientId } from "@/lib/browser-client-id"

export function useProjectWorkspaceSession(projectId: string) {
  const projectQuery = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => getProject(projectId),
  })

  const sessionMutation = useMutation({
    mutationKey: ["project-session", projectId],
    mutationFn: () =>
      createProjectSession(projectId, {
        browserClientId: getBrowserClientId(),
      }),
  })

  const filesQuery = useQuery({
    queryKey: ["project-files", projectId],
    queryFn: () => listProjectFiles(projectId),
    enabled: sessionMutation.isSuccess,
  })

  return {
    projectQuery,
    sessionMutation,
    filesQuery,
  }
}
