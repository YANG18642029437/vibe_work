package com.vibework.controlplane.security;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Git secret 加解密工具，数据库只保存密文、nonce 和 key id。
 */
public class SecretCipher {
  private static final int GCM_TAG_BITS = 128;
  private static final int NONCE_BYTES = 12;

  private final String keyId;
  private final SecretKeySpec key;
  private final SecureRandom random = new SecureRandom();

  public SecretCipher(String keyId, String base64Key) {
    this.keyId = keyId;
    byte[] rawKey = Base64.getDecoder().decode(base64Key);
    this.key = new SecretKeySpec(rawKey, "AES");
  }

  public EncryptedSecret encrypt(String plaintext) {
    try {
      byte[] nonce = new byte[NONCE_BYTES];
      random.nextBytes(nonce);
      Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
      cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(GCM_TAG_BITS, nonce));
      byte[] ciphertext = cipher.doFinal(plaintext.getBytes(StandardCharsets.UTF_8));
      return new EncryptedSecret(
          Base64.getEncoder().encodeToString(ciphertext),
          Base64.getEncoder().encodeToString(nonce),
          keyId
      );
    } catch (GeneralSecurityException exception) {
      throw new IllegalStateException("GIT_SECRET_ENCRYPT_FAILED", exception);
    }
  }

  public String decrypt(String ciphertext, String nonce) {
    try {
      Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
      cipher.init(
          Cipher.DECRYPT_MODE,
          key,
          new GCMParameterSpec(GCM_TAG_BITS, Base64.getDecoder().decode(nonce))
      );
      byte[] plaintext = cipher.doFinal(Base64.getDecoder().decode(ciphertext));
      return new String(plaintext, StandardCharsets.UTF_8);
    } catch (GeneralSecurityException exception) {
      throw new IllegalStateException("GIT_SECRET_DECRYPT_FAILED", exception);
    }
  }

  public record EncryptedSecret(String ciphertext, String nonce, String keyId) {
  }
}
