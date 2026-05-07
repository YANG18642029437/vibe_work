package com.vibework.controlplane.controller;

import com.vibework.controlplane.session.domain.ProjectNotFoundException;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
class ControlPlaneExceptionHandler {

  @ExceptionHandler(ProjectNotFoundException.class)
  @ResponseStatus(HttpStatus.NOT_FOUND)
  Map<String, Object> projectNotFound(ProjectNotFoundException error) {
    return Map.of("error", Map.of("code", "PROJECT_NOT_FOUND", "message", error.getMessage()));
  }

  @ExceptionHandler({IllegalArgumentException.class, IllegalStateException.class})
  @ResponseStatus(HttpStatus.BAD_REQUEST)
  Map<String, Object> badRequest(RuntimeException error) {
    return Map.of("error", Map.of("code", "BAD_REQUEST", "message", error.getMessage()));
  }
}
