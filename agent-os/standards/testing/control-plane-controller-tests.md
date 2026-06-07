# Control-plane Controller Tests

Controller 契约测试使用 MockMvc，重点断言 HTTP 状态、响应信封和错误码。

```java
.andExpect(status().isBadRequest())
.andExpect(jsonPath("$.code").value(ResultData.FAIL))
.andExpect(jsonPath("$.expandData.errorCode").value("PROJECT_STORAGE_CLEANUP_FAILED"));
```

- 成功接口断言 `$.code == ResultData.SUCCESS`，并断言关键 `$.data.*` 字段。
- 失败接口断言 HTTP 状态、`$.code == ResultData.FAIL`、`$.message` 和 `$.expandData.errorCode`。
- 需要追踪链路时断言响应头 `X-Request-Id`，错误场景同时断言 `$.expandData.requestId`。
- 删除、部署、存储清理等有副作用接口，测试必须断言数据库或文件系统最终状态。
- 用测试表达边界：例如 PVC 清理不支持时保留项目元数据，local path 越界时拒绝删除。
