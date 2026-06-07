# Control-plane API Response Envelope

JSON API 默认返回 `ResultData<T>`，不要直接返回裸 DTO。

```json
{ "code": 0, "data": { "...": "..." }, "message": "success", "expandData": {} }
{ "code": 1, "data": null, "message": "...", "expandData": { "errorCode": "..." } }
```

- 成功：`ResultData.success(data)`；无返回体时用 `ResultData.success()`。
- 失败：由异常处理器统一生成 `ResultData.fail(...)`，业务代码不要手写失败 JSON。
- 前端 `apps/web/src/lib/api/control-plane-client.ts` 会自动识别 `code === 0` 并解包 `data`。
- HTTP 状态仍然有意义：业务失败应配合正确的 4xx/5xx 状态。
- 例外：二进制下载、流式文件响应可返回 `ResponseEntity<StreamingResponseBody>`，例如 Skill artifact download。
