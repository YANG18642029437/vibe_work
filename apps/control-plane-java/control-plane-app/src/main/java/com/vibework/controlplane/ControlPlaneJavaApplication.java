package com.vibework.controlplane;

import com.vibework.controlplane.config.VibeWorkProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
@EnableConfigurationProperties(VibeWorkProperties.class)
public class ControlPlaneJavaApplication {

    public static void main(String[] args) {
        SpringApplication.run(ControlPlaneJavaApplication.class, args);
    }
}
