package com.vibework.controlplane.storage;

import com.aliyun.oss.OSS;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;

/**
 * 关闭 OSS 对象流时同步释放 OSS client，避免下载代理泄漏连接。
 */
class OssInputStream extends FilterInputStream {
  private final OSS client;

  OssInputStream(InputStream in, OSS client) {
    super(in);
    this.client = client;
  }

  @Override
  public void close() throws IOException {
    try {
      super.close();
    } finally {
      client.shutdown();
    }
  }
}
