# Java HTTP 调用公共工具类抽离完成总结

日期：2026-04-29  
分支：`codex/coze-mvp-foundation`

## 需求

将 Java 控制面中的 HTTP 调用抽离成公共工具类，避免在业务类中直接拼装 `HttpClient` 请求。

## 完成内容

1. 在 `control-plane-common` 新增公共工具类：
   - `com.vibework.controlplane.support.HttpClientSupport`
2. 工具类能力：
   - 复用单例 `HttpClient`
   - `postJson` 统一 JSON POST（UTF-8、`Content-Type`）
   - 支持传入 header（如 Authorization）
   - 支持请求超时兜底
   - 返回统一 `statusCode + body` 结构
3. 已将 `AiPlanningSupport` 的远程 AI 请求迁移到工具类：
   - 移除业务类中的直接 `HttpClient/HttpRequest/HttpResponse` 构造逻辑
   - 保留原有响应错误解析和 fallback 行为

## 验证记录

> 注意：本机默认 `JAVA_HOME` 为 JDK 17，不满足项目 `release 21`。以下验证已显式切到 JDK 21。

```bash
JAVA_HOME=/Users/yangyongxiang/Desktop/dev/java21 PATH=/Users/yangyongxiang/Desktop/dev/java21/bin:$PATH mvn -pl control-plane-app -am test
JAVA_HOME=/Users/yangyongxiang/Desktop/dev/java21 PATH=/Users/yangyongxiang/Desktop/dev/java21/bin:$PATH mvn -pl control-plane-app -am -DskipTests package
```

结果：

- `mvn test`：`Tests run: 2, Failures: 0, Errors: 0, Skipped: 0`（`AiPlanningSupportTest`）
- `mvn package -DskipTests`：构建成功（Reactor 全模块 `BUILD SUCCESS`）

## 补充说明

一次并发执行 `test` 与 `package` 的尝试触发了 surefire `ClassNotFound` 偶发问题（并发争用同一 `target` 目录）。后续已改为串行执行并验证通过。
