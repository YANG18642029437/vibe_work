# Java HTTP 调用公共工具类抽离设计

日期：2026-04-29

## 背景

当前 Java 控制面的 HTTP 调用在 `AiPlanningSupport` 内部直接使用 `HttpClient` 组装请求，存在以下问题：

1. HTTP 连接与请求拼装逻辑和业务逻辑耦合。
2. 未来新增外部调用时，容易重复实现超时、编码、header 处理。
3. 难以统一治理 HTTP 调用规范。

用户要求将 Java 的 HTTP 调用抽离为公共工具类。

## 目标

1. 在 `control-plane-common` 提供统一 HTTP 工具类。
2. 将 `AiPlanningSupport` 的外部调用迁移为工具类调用。
3. 保持现有 AI 规划行为不变（responses/chat 回退逻辑、错误解析逻辑不变）。

## 非目标

1. 本阶段不引入第三方 HTTP 客户端（OkHttp/Feign）。
2. 不扩展完整重试、中间件链路，仅做当前能力的共用抽象。

## 方案

### 1）公共工具类落位

在 `control-plane-common` 新增：

- `com.vibework.controlplane.support.HttpClientSupport`

能力：

- 复用单例 `HttpClient`（连接超时统一配置）。
- 提供 `postJson` 方法，统一处理：
  - JSON body 编码（UTF-8）
  - `Content-Type: application/json`
  - 可选请求头注入
  - 请求超时兜底
  - 返回 `statusCode + body` 结构

### 2）业务调用迁移

`AiPlanningSupport#sendRemoteRequest` 改为调用 `HttpClientSupport.postJson`，保留原有响应解析与错误信息提取逻辑。

## 验收标准

1. `AiPlanningSupport` 不再直接创建/持有 `HttpClient`。
2. HTTP 请求拼装迁移到 `control-plane-common` 工具类。
3. Java 模块测试与构建通过。
