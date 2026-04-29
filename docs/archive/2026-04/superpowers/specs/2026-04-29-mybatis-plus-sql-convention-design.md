# 2026-04-29 Java MyBatis-Plus SQL 规范设计

## 1. 背景

当前 Java control-plane 已完成 MyBatis-Plus 迁移，但查询实现存在以下风险：

1. 部分查询逻辑在 Service 中通过 `LambdaQueryWrapper + last("limit ...")` 拼接，业务层可读性下降。
2. 随着查询复杂度上升，继续在 Java 代码中堆叠条件会导致维护成本和出错率上升。
3. SQL 逻辑与业务逻辑混写，不利于 DBA/后端协同定位问题。

用户要求新增明确规范：复杂 SQL 必须通过 `resources` 下的 `.xml` 实现，避免在代码中堆砌 SQL 语句。

## 2. 目标

1. 在项目规则中明确 MyBatis-Plus 的“简单查询 / 复杂查询”边界。
2. 将代表性复杂查询迁移到 `mapper.xml`，形成可复用示例。
3. 让后续开发默认遵守“复杂 SQL 写 XML”的落地路径。

## 3. 规范定义

### 3.1 可留在 Java 代码（Wrapper/BaseMapper）

1. 主键或唯一键等值查询。
2. 单表简单条件（1~2 个条件）+ 单一排序。
3. 直接 `insert/updateById/deleteById/selectById`。

### 3.2 必须写入 `resources/mapper/*.xml`

出现以下任一条件即视为复杂 SQL：

1. 多条件动态拼接（尤其带可选条件分支）。
2. 子查询、聚合、窗口函数、分组统计。
3. 多表 `join` 或需要显式控制执行计划的查询。
4. `order by + limit` 组合且对结果顺序有二次语义要求（如“先取最近 N 条再正序展示”）。
5. 任意需要 `.last("...")` 注入 SQL 片段的场景。

## 4. 实施方案

1. 在 `AGENTS.md` 写入项目级约束，作为长期规则。
2. 新增 `mapper.xml` 目录并迁移代表性复杂查询：
   - Deployment 查询（列表/最新/按 deploymentId）。
   - TaskConversation 最近 N 条会话查询（子查询 + 二次排序）。
3. `application.yml` 显式配置 `mybatis-plus.mapper-locations`，确保 XML 稳定加载。

## 5. 非目标

1. 本阶段不改造全部 Wrapper 查询。
2. 本阶段不引入额外 SQL 审计插件或静态扫描器。
3. 本阶段不变更表结构与索引策略。
