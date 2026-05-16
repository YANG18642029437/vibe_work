package com.vibework.controlplane.controller;

import com.vibework.controlplane.common.response.ResultData;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class HealthController {
  @GetMapping("/healthz")
  ResultData<Map<String, String>> healthz() {
    return ResultData.success(Map.of("status", "ok", "service", "control-plane"));
  }
}
