# 2026-04-29 Java MyBatis-Plus SQL 规范执行计划

## 1. 目标

把“复杂 SQL 必须走 mapper.xml”的规范落到规则、代码和验证链路。

## 2. 执行步骤

1. **规则固化**
   - 在 `AGENTS.md` 增加 Java + MyBatis-Plus 规范条款，定义复杂 SQL 进入 XML 的边界。

2. **Mapper 接口扩展**
   - 在 `DeploymentMapper`、`TaskConversationMapper` 新增复杂查询方法签名与 `@Param`。

3. **XML SQL 落地**
   - 新增 `resources/mapper/DeploymentMapper.xml`。
   - 新增 `resources/mapper/TaskConversationMapper.xml`。
   - 将复杂查询迁移到 XML（含子查询 + 排序 + limit 语义）。

4. **Service 改造**
   - `DeploymentServiceImpl` 使用 mapper XML 方法替代 Wrapper + `last("limit ...")`。
   - `TaskConversationServiceImpl` 使用 XML 查询替代 Java 层分页后再二次排序。

5. **配置补齐**
   - 在 `application.yml` 添加 `mybatis-plus.mapper-locations`。

6. **验证**
   - `mvn -pl control-plane-app -am test`
   - `mvn -pl control-plane-app -am -DskipTests package`
   - `pnpm --filter @vibe-work/control-plane test`（确保 Node 端回归）

7. **文档留痕**
   - 更新 `README.md`、`plans/README.md`、`summaries/README.md`、`handover`。
   - 输出本阶段总结文档并记录迁移范围与验证结果。

## 3. 风险与应对

1. **XML 映射路径未加载**
   - 应对：显式配置 `mapper-locations` 并执行构建验证。

2. **SQL 结果顺序变化**
   - 应对：在 XML 中明确排序语义，尤其“取最近 N 条后再正序输出”场景。

3. **后续成员继续在 Java 层拼接复杂 SQL**
   - 应对：规则写入 `AGENTS.md` + README 索引，作为强约束执行。
