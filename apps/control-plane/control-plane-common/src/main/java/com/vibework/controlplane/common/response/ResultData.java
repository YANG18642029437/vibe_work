package com.vibework.controlplane.common.response;

import java.util.HashMap;
import java.util.Map;
import lombok.Data;

/**
 * HTTP API 统一响应包裹对象。
 */
@Data
public class ResultData<T> {
  public static Integer SUCCESS = 0;
  public static Integer FAIL = 1;

  private Integer code;
  private T data;
  private String message;
  private Map<String, Object> expandData = new HashMap<>();

  public static <T> ResultData<T> success() {
    return success(null, "success");
  }

  public static <T> ResultData<T> success(T data) {
    return success(data, "success");
  }

  public static <T> ResultData<T> success(T data, String message) {
    ResultData<T> result = new ResultData<>();
    result.setCode(SUCCESS);
    result.setData(data);
    result.setMessage(message);
    return result;
  }

  public static <T> ResultData<T> fail(String message) {
    ResultData<T> result = new ResultData<>();
    result.setCode(FAIL);
    result.setData(null);
    result.setMessage(message);
    return result;
  }

  public static <T> ResultData<T> fail(String message, Map<String, Object> expandData) {
    ResultData<T> result = fail(message);
    if (expandData != null) {
      result.setExpandData(expandData);
    }
    return result;
  }
}
