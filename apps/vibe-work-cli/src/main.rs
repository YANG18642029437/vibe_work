mod local_intranet;

use clap::{Parser, Subcommand};
use tracing_subscriber::EnvFilter;

#[derive(Debug, Parser)]
#[command(name = "vibe-work", version, about = "Vibe Work local CLI")]
struct Cli {
    #[command(subcommand)]
    command: Command,
}

#[derive(Debug, Subcommand)]
enum Command {
    #[command(name = "local-intranet")]
    LocalIntranet {
        #[command(subcommand)]
        command: LocalIntranetCommand,
    },
}

#[derive(Debug, Subcommand)]
enum LocalIntranetCommand {
    Connect {
        #[arg(long)]
        websocket_url: String,
    },
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
        .without_time()
        .with_target(false)
        .init();

    match Cli::parse().command {
        Command::LocalIntranet {
            command: LocalIntranetCommand::Connect { websocket_url },
        } => local_intranet::connector::connect_local_intranet(&websocket_url).await?,
    }
    Ok(())
}
