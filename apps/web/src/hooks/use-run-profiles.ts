import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  listRunProfiles,
  saveRunProfiles,
  startRunProfile,
  stopRunProfile,
  type RunProfileIndex,
} from "@/lib/api/agent-dialog-client"

export function useRunProfiles(input: {
  agentDialogBaseUrl?: string
  agentDialogSessionId?: string
  accessToken?: string
}) {
  const queryClient = useQueryClient()
  const queryKey = ["run-profiles", input.agentDialogBaseUrl, input.agentDialogSessionId, input.accessToken ?? "none"]
  const request = {
    agentDialogBaseUrl: input.agentDialogBaseUrl!,
    agentDialogSessionId: input.agentDialogSessionId!,
    accessToken: input.accessToken,
  }
  const enabled = Boolean(input.agentDialogBaseUrl && input.agentDialogSessionId)
  const query = useQuery({
    queryKey,
    queryFn: () => listRunProfiles(request),
    enabled,
    retry: false,
  })
  const saveMutation = useMutation({
    mutationFn: (index: RunProfileIndex) => saveRunProfiles({ ...request, index }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey })
    },
  })
  const startMutation = useMutation({
    mutationFn: (profileId: string) => startRunProfile({ ...request, profileId }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey })
    },
  })
  const stopMutation = useMutation({
    mutationFn: (profileId: string) => stopRunProfile({ ...request, profileId }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey })
    },
  })

  return {
    index: query.data?.index,
    runtimeState: query.data?.runtimeState,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error,
    refetch: query.refetch,
    saveProfiles: saveMutation.mutateAsync,
    startProfile: startMutation.mutateAsync,
    stopProfile: stopMutation.mutateAsync,
    isSaving: saveMutation.isPending,
    isStarting: startMutation.isPending,
    isStopping: stopMutation.isPending,
  }
}
