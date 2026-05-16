package com.vibework.controlplane.config;

import com.vibework.controlplane.common.exception.BizException;
import com.vibework.controlplane.common.response.ResultData;
import com.vibework.controlplane.common.exception.ProjectNotFoundException;
import java.util.HashMap;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class GlobalExceptionHandler {

  @ExceptionHandler(BizException.class)
  public ResponseEntity<ResultData<Void>> handleBizException(BizException error) {
    Map<String, Object> expandData = new HashMap<>();
    expandData.put("errorCode", error.getErrorCode());
    return response(error.getHttpStatus(), error, expandData);
  }

  @ExceptionHandler(ProjectNotFoundException.class)
  public ResponseEntity<ResultData<Void>> handleProjectNotFound(ProjectNotFoundException error) {
    Map<String, Object> expandData = new HashMap<>();
    expandData.put("errorCode", "PROJECT_NOT_FOUND");
    return response(HttpStatus.NOT_FOUND.value(), error, expandData);
  }

  @ExceptionHandler({
      IllegalArgumentException.class,
      IllegalStateException.class,
      MissingServletRequestParameterException.class,
      MethodArgumentNotValidException.class
  })
  public ResponseEntity<ResultData<Void>> handleBadRequest(Exception error) {
    Map<String, Object> expandData = new HashMap<>();
    expandData.put("errorCode", "BAD_REQUEST");
    return response(HttpStatus.BAD_REQUEST.value(), error, expandData);
  }

  @ExceptionHandler(Exception.class)
  public ResponseEntity<ResultData<Void>> handleUnknown(Exception error) {
    Map<String, Object> expandData = new HashMap<>();
    expandData.put("errorCode", "INTERNAL_ERROR");
    return response(HttpStatus.INTERNAL_SERVER_ERROR.value(), error, expandData);
  }

  private ResponseEntity<ResultData<Void>> response(int statusCode, Exception error, Map<String, Object> expandData) {
    RequestAttributes requestAttributes = RequestContextHolder.getRequestAttributes();
    if (requestAttributes != null) {
      Object requestId = requestAttributes.getAttribute(
          TraceIdInterceptor.REQUEST_ID_ATTRIBUTE,
          RequestAttributes.SCOPE_REQUEST
      );
      if (requestId instanceof String value && !value.isBlank()) {
        expandData.put("requestId", value);
      }
    }

    String message = error.getMessage();
    if (message == null || message.isBlank()) {
      message = "系统异常";
    }
    ResultData<Void> result = ResultData.fail(message, expandData);
    HttpStatus status = HttpStatus.resolve(statusCode);
    if (status == null) {
      status = HttpStatus.BAD_REQUEST;
    }
    return ResponseEntity.status(status).body(result);
  }
}
