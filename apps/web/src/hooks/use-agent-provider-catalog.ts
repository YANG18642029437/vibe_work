import { useQuery } from "@tanstack/react-query"
import { listProviders } from "@/lib/api/agent-dialog-client"

export function useAgentProviderCatalog(input: {
  agentDialogBaseUrl?: string
  accessToken?: string
}) {
  return useQuery({
    queryKey: ["agent-provider-catalog", input.agentDialogBaseUrl, input.accessToken ?? "none"],
    queryFn: () =>
      listProviders({
        agentDialogBaseUrl: input.agentDialogBaseUrl!,
        accessToken: input.accessToken,
      }),
    enabled: !!input.agentDialogBaseUrl,
    retry: false,
  })
}
