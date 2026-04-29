# 2026-04-29 Java MyBatis-Plus SQL 规范总结

## 1. 本阶段目标

落实 Java 后端 MyBatis-Plus 规范：

1. 复杂 SQL 不在 Java 代码堆砌。
2. 复杂查询必须通过 `resources/mapper/*.xml` 实现。
3. 通过真实代码迁移形成示例基线。

## 2. 完成情况

### 2.1 规则固化

已在 `AGENTS.md` 增加项目级规则：

1. 简单 CRUD 可使用 BaseMapper/Wrapper。
2. 复杂 SQL（动态条件、多表/子查询、聚合、`limit/order` 组合等）必须进入 `mapper.xml`。
3. 禁止在 Java 代码中堆砌 SQL 语句。

### 2.2 代码迁移（代表性复杂查询）

1. 新增 XML：
   - `apps/control-plane-java/control-plane-postgres-mybatis/src/main/resources/mapper/DeploymentMapper.xml`
   - `apps/control-plane-java/control-plane-postgres-mybatis/src/main/resources/mapper/TaskConversationMapper.xml`
2. Mapper 接口扩展：
   - `DeploymentMapper`：列表/最新/按 deploymentId 查询改为 XML 方法。
   - `TaskConversationMapper`：最近 N 条会话查询改为 XML 方法。
3. Service 改造：
   - `DeploymentServiceImpl` 去除 `LambdaQueryWrapper + last("limit ...")`。
   - `TaskConversationServiceImpl` 去除 Java 层分页后再排序逻辑，改为 SQL 子查询后正序输出。
4. 配置补齐：
   - `application.yml` 新增 `mybatis-plus.mapper-locations: classpath*:/mapper/**/*.xml`。

## 3. 验证记录

在仓库执行：

```bash
JAVA_HOME=/Users/yangyongxiang/Desktop/dev/zulu21.50.19-ca-jdk21.0.11-macosx_aarch64/Contents/Home PATH=$JAVA_HOME/bin:$PATH mvn -pl control-plane-app -am test
JAVA_HOME=/Users/yangyongxiang/Desktop/dev/zulu21.50.19-ca-jdk21.0.11-macosx_aarch64/Contents/Home PATH=$JAVA_HOME/bin:$PATH mvn -pl control-plane-app -am -DskipTests package
pnpm --filter @vibe-work/control-plane test
```

结果：

1. Maven `test`：`BUILD SUCCESS`
2. Maven `package`：`BUILD SUCCESS`
3. Node control-plane tests：`tests 48 / pass 48 / fail 0`

## 4. 结论

MyBatis-Plus 复杂 SQL 规范已完成落地：规则已固化、示例已迁移、构建与测试通过。后续新增复杂查询应默认走 `mapper.xml` 路径。
