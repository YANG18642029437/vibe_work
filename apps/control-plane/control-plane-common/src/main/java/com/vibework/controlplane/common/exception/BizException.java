package com.vibework.controlplane.common.exception;

import lombok.Getter;

/**
 * 业务异常，携带统一错误码和 HTTP 状态码。
 */
@Getter
public class BizException extends RuntimeException {
  private final String errorCode;
  private final int httpStatus;

  public BizException(String message) {
    this("BIZ_ERROR", message, 400);
  }

  public BizException(String errorCode, String message, int httpStatus) {
    super(message);
    this.errorCode = errorCode;
    this.httpStatus = httpStatus;
  }
}
