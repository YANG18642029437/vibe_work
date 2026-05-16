import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { installSkill, listSkills, type AgentSkillSummary } from "@/lib/api/agent-dialog-client"

export function useAgentSkills(input: {
  agentDialogBaseUrl?: string
  agentDialogSessionId?: string
  accessToken?: string
}) {
  const queryClient = useQueryClient()
  const queryKey = ["agent-skills", input.agentDialogBaseUrl, input.agentDialogSessionId, input.accessToken ?? "none"]
  const skillsQuery = useQuery({
    queryKey,
    queryFn: () =>
      listSkills({
        agentDialogBaseUrl: input.agentDialogBaseUrl!,
        agentDialogSessionId: input.agentDialogSessionId!,
        accessToken: input.accessToken,
      }),
    enabled: !!input.agentDialogBaseUrl && !!input.agentDialogSessionId,
    retry: false,
  })
  const installMutation = useMutation({
    mutationFn: (skill: Pick<AgentSkillSummary, "skillCode" | "latestVersionName">) =>
      installSkill({
        agentDialogBaseUrl: input.agentDialogBaseUrl!,
        agentDialogSessionId: input.agentDialogSessionId!,
        accessToken: input.accessToken,
        skillCode: skill.skillCode,
        version: skill.latestVersionName,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey })
    },
  })

  return {
    skills: skillsQuery.data?.skills ?? [],
    source: skillsQuery.data?.source ?? "unconfigured",
    message: skillsQuery.data?.message,
    isLoading: skillsQuery.isLoading,
    isError: skillsQuery.isError,
    error: skillsQuery.error,
    installSkill: installMutation.mutate,
    installingSkillCode: installMutation.variables?.skillCode,
    isInstalling: installMutation.isPending,
  }
}
