use anyhow::Context;
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use serde_json::json;
use tokio_tungstenite::{connect_async, tungstenite::Message};
use tracing::{info, warn};

use super::http_runner::{ConnectorHttpRequest, run_http_request};

#[derive(Debug, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum AgentDialogFrame {
    HttpRequest(ConnectorHttpRequest),
    #[serde(other)]
    Other,
}

pub async fn connect_local_intranet(websocket_url: &str) -> anyhow::Result<()> {
    let (socket, _) = connect_async(websocket_url)
        .await
        .with_context(|| format!("failed to connect websocket: {websocket_url}"))?;
    println!("status: connected");
    info!("status: connected");
    let (mut writer, mut reader) = socket.split();

    while let Some(message) = reader.next().await {
        let message = message.context("failed to read websocket message")?;
        let Message::Text(text) = message else {
            continue;
        };
        let frame = match serde_json::from_str::<AgentDialogFrame>(&text) {
            Ok(frame) => frame,
            Err(error) => {
                warn!(%error, "ignored invalid frame");
                continue;
            }
        };
        let AgentDialogFrame::HttpRequest(request) = frame else {
            continue;
        };
        let request_id = request.request_id.clone();
        let method = request.method.clone();
        let path = request
            .url
            .parse::<http::Uri>()
            .ok()
            .and_then(|uri| uri.path_and_query().map(ToString::to_string))
            .unwrap_or_else(|| request.url.clone());
        let response = match run_http_request(request).await {
            Ok(response) => serde_json::to_value(response)?,
            Err(error) => json!({
                "type": "http_response",
                "requestId": request_id,
                "status": 0,
                "headers": {},
                "durationMs": 0,
                "errorType": error.to_string()
            }),
        };
        writer
            .send(Message::Text(response.to_string().into()))
            .await
            .context("failed to send websocket response")?;
        println!("{method} {path} -> response sent");
        info!(%method, %path, "request completed");
    }
    println!("status: disconnected");
    info!("status: disconnected");
    Ok(())
}
