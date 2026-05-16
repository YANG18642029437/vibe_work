package com.vibework.controlplane.common.exception;

public class ProjectNotFoundException extends BizException {
  private static final String ERROR_CODE = "PROJECT_NOT_FOUND";
  private static final int HTTP_STATUS = 404;

  public ProjectNotFoundException(String projectId) {
    super(ERROR_CODE, ERROR_CODE + ":" + projectId, HTTP_STATUS);
  }
}
