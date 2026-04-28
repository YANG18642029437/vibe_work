package com.vibework.controlplane.support;

import com.vibework.controlplane.exception.AppException;
import java.io.IOException;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.TimeUnit;
import org.springframework.stereotype.Component;

@Component
public class ProcessRunner {

    public record ProcessResult(int exitCode, String stdout, String stderr) {
    }

    public ProcessResult run(List<String> command, String stdin, Duration timeout) {
        try {
            ProcessBuilder processBuilder = new ProcessBuilder(command);
            Process process = processBuilder.start();
            if (stdin != null) {
                try (OutputStreamWriter writer = new OutputStreamWriter(process.getOutputStream(), StandardCharsets.UTF_8)) {
                    writer.write(stdin);
                }
            } else {
                process.getOutputStream().close();
            }
            boolean finished = process.waitFor(timeout.toMillis(), TimeUnit.MILLISECONDS);
            if (!finished) {
                process.destroyForcibly();
                throw new AppException("K8S_COMMAND_TIMEOUT", "k8s command timeout: " + String.join(" ", command), 504);
            }
            String stdout = new String(process.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
            String stderr = new String(process.getErrorStream().readAllBytes(), StandardCharsets.UTF_8);
            return new ProcessResult(process.exitValue(), stdout, stderr);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new AppException("K8S_COMMAND_INTERRUPTED", exception.getMessage(), 500);
        } catch (IOException exception) {
            throw new AppException("K8S_COMMAND_ERROR", exception.getMessage(), 500);
        }
    }
}
