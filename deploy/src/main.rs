// Temporary native entry point while the playable simulation runs in Node.
// Forward the handshake to one fixed service. Preserve frame boundaries,
// compression, heartbeat and seat replacement close codes via a byte tunnel.
use axum::{
    Router,
    body::Body,
    extract::Request,
    http::{HeaderMap, StatusCode, header},
    response::{IntoResponse, Response},
    routing::get,
};
use earth_deploy::VERSION;
use hyper::{client::conn::http1, upgrade};
use hyper_util::rt::TokioIo;
use std::time::Duration;
use tokio::{io::copy_bidirectional, net::TcpStream, time::timeout};

async fn upstream(
    path: &str,
    headers: &HeaderMap,
) -> Result<hyper::Response<hyper::body::Incoming>, StatusCode> {
    let unavailable = StatusCode::BAD_GATEWAY;
    let stream = TcpStream::connect("earth:8080")
        .await
        .map_err(|_| unavailable)?;
    let (mut client, connection) = http1::handshake(TokioIo::new(stream))
        .await
        .map_err(|_| unavailable)?;
    tokio::spawn(async move {
        let _ = connection.with_upgrades().await;
    });
    let mut request = Request::get(path);
    for name in [
        header::HOST,
        header::ORIGIN,
        header::SEC_WEBSOCKET_KEY,
        header::SEC_WEBSOCKET_VERSION,
        header::SEC_WEBSOCKET_EXTENSIONS,
        header::SEC_WEBSOCKET_PROTOCOL,
    ] {
        if let Some(value) = headers.get(&name) {
            request = request.header(name, value);
        }
    }
    if path == "/ws" {
        request = request
            .header(header::UPGRADE, "websocket")
            .header(header::CONNECTION, "upgrade");
    }
    let request = request
        .body(Body::empty())
        .map_err(|_| StatusCode::BAD_REQUEST)?;
    client.send_request(request).await.map_err(|_| unavailable)
}

async fn health(headers: HeaderMap) -> Result<Response, StatusCode> {
    let response = timeout(Duration::from_secs(2), upstream("/health", &headers))
        .await
        .map_err(|_| StatusCode::GATEWAY_TIMEOUT)??;
    if !response.status().is_success() {
        return Err(StatusCode::SERVICE_UNAVAILABLE);
    }
    Ok((
        [
            (header::CONTENT_TYPE, "application/json"),
            (header::CACHE_CONTROL, "no-store"),
        ],
        format!(r#"{{"ok":true,"minClient":{VERSION},"maxClient":{VERSION}}}"#),
    )
        .into_response())
}

async fn socket(mut request: Request) -> Result<Response, StatusCode> {
    let headers = request.headers();
    if !headers
        .get(header::UPGRADE)
        .is_some_and(|v| v.as_bytes().eq_ignore_ascii_case(b"websocket"))
        || !headers.contains_key(header::SEC_WEBSOCKET_KEY)
        || request.uri().query().is_some()
    {
        return Err(StatusCode::BAD_REQUEST);
    }
    let mut response = timeout(Duration::from_secs(5), upstream("/ws", headers))
        .await
        .map_err(|_| StatusCode::GATEWAY_TIMEOUT)??;
    if response.status() != StatusCode::SWITCHING_PROTOCOLS {
        return Err(StatusCode::BAD_GATEWAY);
    }
    let downstream = upgrade::on(&mut request);
    let upstream = upgrade::on(&mut response);
    tokio::spawn(async move {
        if let Ok((a, b)) = tokio::try_join!(downstream, upstream) {
            let _ = copy_bidirectional(&mut TokioIo::new(a), &mut TokioIo::new(b)).await;
        }
    });
    Ok(response.map(|_| Body::empty()))
}

#[tokio::main]
async fn main() -> std::io::Result<()> {
    let listener = tokio::net::TcpListener::bind("0.0.0.0:8081").await?;
    let app = Router::new()
        .route("/health", get(health))
        .route("/ws", get(socket));
    axum::serve(listener, app).await
}
