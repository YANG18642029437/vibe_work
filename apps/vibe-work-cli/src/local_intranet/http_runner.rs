use std::collections::BTreeMap;
use std::time::{Duration, Instant};

use anyhow::Context;
use base64::prelude::{BASE64_STANDARD, Engine as _};
use reqwest::header::{HeaderMap, HeaderName, HeaderValue};
use serde::{Deserialize, Serialize};

const MAX_RESPONSE_BYTES: usize = 1024 * 1024;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectorHttpRequest {
    pub request_id: String,
    pub method: String,
    pub url: String,
    #[serde(default)]
    pub headers: BTreeMap<String, String>,
    pub body_base64: Option<String>,
    pub timeout_ms: Option<u64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectorHttpResponse {
    #[serde(rename = "type")]
    pub frame_type: &'static str,
    pub request_id: String,
    pub status: u16,
    pub headers: BTreeMap<String, String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub body_base64: Option<String>,
    pub duration_ms: u128,
}

pub async fn run_http_request(
    input: ConnectorHttpRequest,
) -> anyhow::Result<ConnectorHttpResponse> {
    let started_at = Instant::now();
    let client = reqwest::Client::builder()
        .timeout(Duration::from_millis(input.timeout_ms.unwrap_or(10_000)))
        .build()
        .context("failed to build HTTP client")?;
    let mut request = client.request(input.method.parse()?, &input.url);
    let headers = to_header_map(&input.headers)?;
    if !headers.is_empty() {
        request = request.headers(headers);
    }
    if let Some(body_base64) = input.body_base64 {
        request = request.body(BASE64_STANDARD.decode(body_base64)?);
    }

    let response = request.send().await.context("HTTP request failed")?;
    let status = response.status().as_u16();
    let headers = response
        .headers()
        .iter()
        .filter_map(|(name, value)| Some((name.to_string(), value.to_str().ok()?.to_string())))
        .collect::<BTreeMap<_, _>>();
    let bytes = response
        .bytes()
        .await
        .context("failed to read HTTP response body")?;
    let limited = &bytes[..bytes.len().min(MAX_RESPONSE_BYTES)];

    Ok(ConnectorHttpResponse {
        frame_type: "http_response",
        request_id: input.request_id,
        status,
        headers,
        body_base64: Some(BASE64_STANDARD.encode(limited)),
        duration_ms: started_at.elapsed().as_millis(),
    })
}

fn to_header_map(headers: &BTreeMap<String, String>) -> anyhow::Result<HeaderMap> {
    let mut map = HeaderMap::new();
    for (name, value) in headers {
        map.insert(
            HeaderName::from_bytes(name.as_bytes())?,
            HeaderValue::from_str(value)?,
        );
    }
    Ok(map)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;

    #[tokio::test]
    async fn executes_local_http_requests_and_returns_base64_body() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();
        let server = tokio::spawn(async move {
            let (mut stream, _) = listener.accept().await.unwrap();
            let mut buffer = [0_u8; 1024];
            let _ = stream.read(&mut buffer).await.unwrap();
            stream
                .write_all(
                    b"HTTP/1.1 200 OK\r\ncontent-type: application/json\r\ncontent-length: 18\r\n\r\n{\"path\":\"/health\"}",
                )
                .await
                .unwrap();
        });

        let response = run_http_request(ConnectorHttpRequest {
            request_id: "req_1".to_string(),
            method: "GET".to_string(),
            url: format!("http://127.0.0.1:{port}/health"),
            headers: BTreeMap::new(),
            body_base64: None,
            timeout_ms: Some(1000),
        })
        .await
        .unwrap();

        server.await.unwrap();
        assert_eq!(response.status, 200);
        let body = BASE64_STANDARD
            .decode(response.body_base64.unwrap())
            .unwrap();
        assert!(String::from_utf8(body).unwrap().contains("/health"));
        assert!(response.duration_ms < 1000);
    }
}
