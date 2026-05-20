# Agent Dialog 历史记录 Chunk 化设计

日期：2026-05-20
状态：已确认，待实施
关联模块：`apps/agent-dialog`、`apps/web`

## 背景

当前 `agent-dialog` 将 transcript 事件追加写入 `.agent-state/transcript-events.jsonl`，Web 进入工作台后通过 `/transcript` 预加载历史。随着一个工作台长期使用，单文件会持续变大；同时前端当前会循环拉取直到 `hasMore=false`，导致进入页面时加载过多历史事件。

项目尚未上线，不需要兼容旧的 `transcript-events.jsonl` 文件，也不需要迁移历史数据。新设计可以直接切换为 chunk 化历史文件。

## 目标

1. transcript 不再集中写入单个文件，而是按 chunk 分片保存。
2. 进入工作台时只加载当前会话最新一页历史。
3. 用户在消息列表向上滚动到顶部时，按需加载更早历史。
4. SSE 继续负责实时事件追加；断线恢复时只补 `latestSeq` 之后的新事件。
5. `session-metadata.json` 继续只保存会话索引、标题、收藏、归档和摘要，不保存完整正文。

## 非目标

1. 不兼容旧 `.agent-state/transcript-events.jsonl`。
2. 不做旧历史迁移脚本。
3. 不做跨项目历史搜索。
4. 不把历史记录搬到 control-plane 数据库。
5. 不在第一版引入全文索引或压缩归档。

## 文件结构

新的持久化结构：

```text
.agent-state/
  session.json
  session-metadata.json
  history/
    index.json
    chunks/
      000001.jsonl
      000002.jsonl
      000003.jsonl
```

`history/index.json` 记录 chunk 边界：

```json
{
  "schemaVersion": 1,
  "currentChunkId": "000003",
  "latestSeq": 2840,
  "chunks": [
    {
      "id": "000003",
      "path": "history/chunks/000003.jsonl",
      "fromSeq": 2001,
      "toSeq": 2840,
      "eventCount": 840,
      "byteSize": 1530000,
      "createdAt": "2026-05-20T10:00:00.000Z",
      "updatedAt": "2026-05-20T10:30:00.000Z"
    }
  ]
}
```

## Chunk 写入规则

`RuntimeStateStore.appendTranscriptEvent()` 不再写 `transcript-events.jsonl`，而是委托新的 history store：

1. 忽略 `heartbeat`。
2. 读取 `history/index.json`。
3. 如果没有当前 chunk，创建 `000001.jsonl`。
4. 如果当前 chunk 达到阈值，创建下一个 chunk。
5. 将事件追加写入当前 chunk。
6. 更新当前 chunk 的 `fromSeq`、`toSeq`、`eventCount`、`byteSize`、`updatedAt` 和 index 的 `latestSeq`。

第一版阈值固定为常量：

```text
maxEventsPerChunk = 1000
maxBytesPerChunk = 2MB
defaultPageSize = 80
maxPageSize = 200
```

后续如有需要，再暴露为环境变量。

## Transcript API

沿用现有路径，但改为真正分页：

```text
GET /v1/sessions/:sessionId/transcript?direction=backward&limit=80
GET /v1/sessions/:sessionId/transcript?direction=backward&beforeSeq=2761&limit=80
GET /v1/sessions/:sessionId/transcript?direction=forward&afterSeq=2840&limit=80
```

参数：

| 参数 | 默认 | 说明 |
|---|---:|---|
| `direction` | `backward` | `backward` 读取更早历史，`forward` 读取更新事件 |
| `beforeSeq` | 无 | backward 模式下读取小于该 seq 的事件 |
| `afterSeq` | 无 | forward 模式下读取大于该 seq 的事件 |
| `limit` | `80` | 最大 `200` |

响应：

```json
{
  "sessionId": "adlg_xxx",
  "events": [],
  "latestSeq": 2840,
  "hasMore": true,
  "page": {
    "fromSeq": 2761,
    "toSeq": 2840,
    "prevCursor": "beforeSeq=2761",
    "nextCursor": "afterSeq=2840",
    "hasMoreBefore": true,
    "hasMoreAfter": false
  }
}
```

兼容说明：接口路径保留，响应新增 `page`。前端新逻辑使用 `page`；`hasMore` 可暂时等价于 `page.hasMoreBefore`，便于过渡内部调用。

## 读取算法

### 最新页

进入工作台时，Web 调：

```text
GET /transcript?direction=backward&limit=80
```

服务端从 `history/index.json` 的最后一个 chunk 开始倒序读取，直到收集到 `limit` 条事件或没有更早 chunk。

返回的 `events` 仍按 `seq` 升序排列，方便前端 reducer 顺序消费。

### 更早页

用户向上滚动到顶部时，Web 使用上一页返回的 `prevCursor`：

```text
GET /transcript?direction=backward&beforeSeq=<fromSeq>&limit=80
```

服务端查找包含 `beforeSeq` 之前事件的 chunk，必要时跨 chunk 读取。

### 实时补洞

SSE 断线重连或收到 `replay_gap` 时，Web 调：

```text
GET /transcript?direction=forward&afterSeq=<latestSeq>&limit=200
```

只补当前页面已知最新 seq 后的事件，不回补完整历史。

## 前端行为

`useAgentSessionStream` 当前会循环拉取 transcript 直到 `hasMore=false`。新逻辑调整为：

1. 首次只加载最新一页。
2. 保存 `prevCursor`、`hasMoreBefore` 和当前已知 `latestSeq`。
3. SSE 事件实时 append。
4. 消息列表向上滚动到顶部时触发 `loadOlder()`，把旧页 prepend 到当前消息状态。
5. `replay_gap` 或断线恢复时只使用 `direction=forward&afterSeq=<latestSeq>` 补实时缺口。

前端状态需要避免重复事件：

1. reducer 或调用层以 `seq` 去重。
2. older page prepend 后仍保持整体按 `seq` 升序。
3. 如果用户连续触顶，只允许一个 older page 请求在途。

## 最近会话列表

最近会话列表仍由 `session-metadata.json` 提供。第一版可以保留当前 `limit=20`，后续再为它增加 cursor 分页：

```text
GET /v1/sessions?projectId=xxx&limit=20&cursor=xxx
```

本次重点先解决 transcript 内容加载和历史文件单点膨胀问题。

## 错误与恢复

1. `history/index.json` 不存在时，初始化空 index 和 `000001.jsonl`。
2. chunk 文件缺失时，返回可诊断错误，不自动伪造事件。
3. index 损坏时保留损坏文件为 `.corrupt.<timestamp>`，重新初始化空历史；当前会话可继续运行。
4. 写入 chunk 失败时，事件仍广播给当前 SSE，但返回日志错误；后续需要在 smoke 中暴露该风险。

## 验收标准

1. 新建工作台后存在 `.agent-state/history/index.json` 和 `chunks/000001.jsonl`。
2. 发送消息后，非 heartbeat 事件写入当前 chunk，`index.json` 的 `latestSeq` 和 chunk 统计更新。
3. 单个 chunk 达到阈值后自动创建下一个 chunk。
4. Web 进入工作台只请求最新一页 transcript，不再循环拉完整历史。
5. 消息列表向上滚动到顶部时能加载更早历史，并按 seq 顺序展示。
6. SSE 实时事件继续追加显示；断线补洞只请求 `afterSeq` 之后的事件。
