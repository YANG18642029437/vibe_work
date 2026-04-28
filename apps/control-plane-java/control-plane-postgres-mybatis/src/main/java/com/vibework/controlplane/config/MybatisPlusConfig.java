package com.vibework.controlplane.config;

import org.mybatis.spring.annotation.MapperScan;
import org.springframework.context.annotation.Configuration;

@Configuration
@MapperScan("com.vibework.controlplane.mapper")
public class MybatisPlusConfig {
}
