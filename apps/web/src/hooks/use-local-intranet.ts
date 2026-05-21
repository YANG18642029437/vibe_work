import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  createLocalIntranetLease,
  getLocalIntranet,
  revokeLocalIntranetLease,
  saveLocalIntranetAllowlist,
} from "@/lib/api/agent-dialog-client"
import type { LocalIntranetAllowlistEntry } from "@/lib/api/agent-dialog-client"

export function useLocalIntranet(input: {
  agentDialogBaseUrl?: string
  agentDialogSessionId?: string
  accessToken?: string
}) {
  const queryClient = useQueryClient()
  const queryKey = ["local-intranet", input.agentDialogBaseUrl, input.agentDialogSessionId, input.accessToken ?? "none"]
  const request = {
    agentDialogBaseUrl: input.agentDialogBaseUrl!,
    agentDialogSessionId: input.agentDialogSessionId!,
    accessToken: input.accessToken,
  }
  const enabled = Boolean(input.agentDialogBaseUrl && input.agentDialogSessionId)
  const query = useQuery({
    queryKey,
    queryFn: () => getLocalIntranet(request),
    enabled,
    retry: false,
    refetchInterval: (query) => query.state.data?.status === "waiting" ? 2000 : false,
  })
  const createLease = useMutation({
    mutationFn: () => createLocalIntranetLease(request),
    onSuccess: async () => queryClient.invalidateQueries({ queryKey }),
  })
  const revokeLease = useMutation({
    mutationFn: () => revokeLocalIntranetLease(request),
    onSuccess: async () => queryClient.invalidateQueries({ queryKey }),
  })
  const saveAllowlist = useMutation({
    mutationFn: (allowlist: LocalIntranetAllowlistEntry[]) => saveLocalIntranetAllowlist({ ...request, allowlist }),
    onSuccess: async () => queryClient.invalidateQueries({ queryKey }),
  })

  return {
    state: query.data,
    isFetching: query.isFetching,
    error: query.error,
    refetch: query.refetch,
    createLease: createLease.mutateAsync,
    revokeLease: revokeLease.mutateAsync,
    saveAllowlist: saveAllowlist.mutateAsync,
    isCreatingLease: createLease.isPending,
    isRevokingLease: revokeLease.isPending,
    isSavingAllowlist: saveAllowlist.isPending,
  }
}
