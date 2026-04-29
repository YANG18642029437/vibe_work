import type { ConversationEvent, ConversationEventType, RuntimePanelTab, TaskConversationMessage } from "@/types/workbench";

const eventCopy: Record<ConversationEventType, { title: string; description: string }> = {
  user_message: {
    title: "用户需求",
    description: "项目上下文中的自然语言输入。"
  },
  assistant_thought: {
    title: "思考过程",
    description: "Agent 对需求和上下文的阶段性理解。"
  },
  file_read_event: {
    title: "读取文件",
    description: "Agent 读取项目文件以补充上下文。"
  },
  planning_result: {
    title: "规划结果",
    description: "pi-agent 或本地规划器生成的执行方案。"
  },
  code_reference: {
    title: "代码引用",
    description: "Agent 引用的关键代码或配置片段。"
  },
  command_suggestion: {
    title: "命令建议",
    description: "建议用户确认或后续执行的命令。"
  },
  runtime_command: {
    title: "运行命令",
    description: "发送到 sandbox runtime-agent 的命令。"
  },
  runtime_output: {
    title: "运行输出",
    description: "sandbox runtime-agent 返回的执行结果。"
  },
  test_result: {
    title: "测试结果",
    description: "测试或验证命令返回的结果。"
  },
  deployment_event: {
    title: "部署事件",
    description: "部署入口或部署历史产生的状态。"
  }
};

const resultLooksLikeTest = (content: string): boolean => {
  const normalized = content.toLowerCase();
  return ["test", "tests", "passed", "failed", "vitest", "mvn", "build success", "build failure"].some((keyword) =>
    normalized.includes(keyword)
  );
};

const resultLooksLikeDeployment = (content: string): boolean => {
  const normalized = content.toLowerCase();
  return ["deploy", "deployment", "publish", "release", "发布", "上线"].some((keyword) => normalized.includes(keyword));
};

const semanticEventTypes = new Set<ConversationEventType>([
  "assistant_thought",
  "file_read_event",
  "planning_result",
  "code_reference",
  "command_suggestion",
  "runtime_command",
  "runtime_output",
  "test_result",
  "deployment_event"
]);

export const parseKeyValueContent = (content: string): Record<string, string> => {
  const metadata: Record<string, string> = {};
  content
    .split(" | ")
    .map((part) => part.trim())
    .filter(Boolean)
    .forEach((part) => {
      const separatorIndex = part.indexOf("=");
      if (separatorIndex <= 0) {
        return;
      }
      const key = part.slice(0, separatorIndex).trim();
      const value = part.slice(separatorIndex + 1).trim();
      if (key && value) {
        metadata[key] = value;
      }
    });
  return metadata;
};

const eventTypeFromMessage = (message: TaskConversationMessage): ConversationEventType => {
  if (semanticEventTypes.has(message.kind as ConversationEventType)) {
    return message.kind as ConversationEventType;
  }
  if (message.kind === "prompt") {
    return "user_message";
  }
  if (message.kind === "plan") {
    return "planning_result";
  }
  if (message.kind === "command") {
    return "runtime_command";
  }
  if (message.kind === "result") {
    if (resultLooksLikeDeployment(message.content)) {
      return "deployment_event";
    }
    return resultLooksLikeTest(message.content) ? "test_result" : "runtime_output";
  }
  return message.role === "user" ? "user_message" : "assistant_thought";
};

export const toConversationEvent = (message: TaskConversationMessage): ConversationEvent => {
  const type = eventTypeFromMessage(message);
  const copy = eventCopy[type];
  const parsedMetadata = parseKeyValueContent(message.content);
  const metadata = Object.keys(parsedMetadata).length > 0 ? parsedMetadata : undefined;

  return {
    id: message.messageId,
    taskId: message.taskId,
    type,
    title: copy.title,
    description: copy.description,
    content: message.content,
    createdAt: message.createdAt,
    role: message.role,
    rawKind: message.kind,
    metadata
  };
};

export const toConversationEvents = (messages: TaskConversationMessage[]): ConversationEvent[] => messages.map(toConversationEvent);

export const suggestRuntimePanelTabByMessages = (messages: TaskConversationMessage[]): RuntimePanelTab | null => {
  const latestEvent = toConversationEvents(messages).at(-1);
  if (!latestEvent) {
    return null;
  }
  if (latestEvent.type === "deployment_event") {
    return "deploy";
  }
  if (latestEvent.type === "runtime_output" || latestEvent.type === "test_result" || latestEvent.type === "runtime_command") {
    return "output";
  }
  return null;
};
