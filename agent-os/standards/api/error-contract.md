# Control-plane Error Contract

业务错误用 `BizException(errorCode, message, httpStatus)` 表达，由 `GlobalExceptionHandler` 统一转响应。

```java
throw new BizException("SKILL_NOT_FOUND", "skill not found: " + skillCode, 404);
```

- `expandData.errorCode` 是前端和测试识别错误类型的稳定字段。
- `X-Request-Id` 每个响应都要有；错误响应还要把 `requestId` 放入 `expandData.requestId`。
- 找不到项目用 `ProjectNotFoundException`，错误码固定为 `PROJECT_NOT_FOUND`，HTTP 状态为 404。
- 参数错误、非法状态、Spring 参数校验错误统一映射为 `BAD_REQUEST`。
- 未预期异常统一映射为 `INTERNAL_ERROR`，不要把敏感内部细节暴露给前端。
- 新增错误码使用大写下划线命名，按领域加前缀，例如 `SKILL_*`、`PROJECT_*`。
