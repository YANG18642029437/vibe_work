package com.vibework.controlplane.storage;

import java.io.InputStream;
import java.io.IOException;

/**
 * 从对象存储读取的 Skill 包流。
 */
public record SkillObjectStream(
    InputStream inputStream,
    String contentType,
    long contentLength
) implements AutoCloseable {
  @Override
  public void close() throws IOException {
    inputStream.close();
  }
}
