use std::{
    collections::HashMap,
    path::Path,
    pin::Pin,
    sync::{Arc, Mutex},
    task::{Context, Poll},
};

use axum::{
    body::Body,
    http::{HeaderMap, HeaderValue, Method, StatusCode, header},
    response::Response,
};
use bytes::Bytes;
use futures_core::Stream;
use tokio::{
    fs::File,
    io::{AsyncRead, AsyncSeekExt},
    sync::watch,
};

use crate::auth::json_error;

const STREAM_CHUNK_BYTES: usize = 64 * 1024;

#[derive(Clone, Default)]
pub struct ActiveStreamRegistry {
    inner: Arc<Mutex<HashMap<String, watch::Sender<bool>>>>,
}

impl ActiveStreamRegistry {
    pub fn subscribe_device(&self, device_id: &str) -> watch::Receiver<bool> {
        let mut guard = self.inner.lock().unwrap();
        if let Some(tx) = guard.get(device_id) {
            if *tx.borrow() {
                let (new_tx, rx) = watch::channel(false);
                guard.insert(device_id.to_string(), new_tx);
                return rx;
            }
            return tx.subscribe();
        }
        let (tx, rx) = watch::channel(false);
        guard.insert(device_id.to_string(), tx);
        rx
    }

    pub fn abort_device_streams(&self, device_id: &str) {
        let mut guard = self.inner.lock().unwrap();
        if let Some(tx) = guard.remove(device_id) {
            let _ = tx.send(true);
        }
    }
}

struct ChunkedRevocableStream {
    file: File,
    remaining: u64,
    cancel_rx: watch::Receiver<bool>,
    buf: Vec<u8>,
}

impl Stream for ChunkedRevocableStream {
    type Item = Result<Bytes, std::io::Error>;

    fn poll_next(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Option<Self::Item>> {
        if *self.cancel_rx.borrow() {
            return Poll::Ready(Some(Err(std::io::Error::new(
                std::io::ErrorKind::PermissionDenied,
                "device_revoked",
            ))));
        }
        if self.remaining == 0 {
            return Poll::Ready(None);
        }
        let to_read = (self.remaining as usize).min(STREAM_CHUNK_BYTES);
        let this = self.get_mut();
        if this.buf.len() < to_read {
            this.buf.resize(to_read, 0);
        }
        let mut read_buf = tokio::io::ReadBuf::new(&mut this.buf[..to_read]);
        match Pin::new(&mut this.file).poll_read(cx, &mut read_buf) {
            Poll::Pending => Poll::Pending,
            Poll::Ready(Err(e)) => Poll::Ready(Some(Err(e))),
            Poll::Ready(Ok(())) => {
                let n = read_buf.filled().len();
                if n == 0 {
                    this.remaining = 0;
                    Poll::Ready(None)
                } else {
                    this.remaining = this.remaining.saturating_sub(n as u64);
                    Poll::Ready(Some(Ok(Bytes::copy_from_slice(read_buf.filled()))))
                }
            }
        }
    }
}

pub fn content_type_for_path(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .as_deref()
    {
        Some("flac") => "audio/flac",
        Some("m4a") | Some("alac") | Some("aac") => "audio/mp4",
        Some("wav") => "audio/wav",
        Some("mp3") => "audio/mpeg",
        Some("ogg") => "audio/ogg",
        Some("opus") => "audio/opus",
        _ => "application/octet-stream",
    }
}

pub fn parse_byte_range(raw: &str, file_size: u64) -> Option<(u64, u64)> {
    let spec = raw.trim().strip_prefix("bytes=")?;
    let (start_str, end_str) = spec.split_once('-')?;
    if file_size == 0 {
        return None;
    }
    if start_str.is_empty() {
        let suffix: u64 = end_str.trim().parse().ok()?;
        if suffix == 0 {
            return None;
        }
        let start = file_size.saturating_sub(suffix);
        return Some((start, file_size - 1));
    }
    let start: u64 = start_str.trim().parse().ok()?;
    if start >= file_size {
        return None;
    }
    let end = if end_str.trim().is_empty() {
        file_size - 1
    } else {
        end_str.trim().parse::<u64>().ok()?.min(file_size - 1)
    };
    if end < start {
        return None;
    }
    Some((start, end))
}

pub async fn stream_file_response(
    method: &Method,
    headers: &HeaderMap,
    path: &Path,
    cancel_rx: watch::Receiver<bool>,
) -> Response {
    let meta = match tokio::fs::metadata(path).await {
        Ok(m) => m,
        Err(_) => {
            return json_error(
                StatusCode::NOT_FOUND,
                "MEDIA_FILE_MISSING",
                "Track media file is missing or inaccessible",
            );
        }
    };
    let file_size = meta.len();
    let mime = content_type_for_path(path);

    if let Some(range_val) = headers.get(header::RANGE).and_then(|v| v.to_str().ok()) {
        let Some((start, end)) = parse_byte_range(range_val, file_size) else {
            let mut resp = json_error(
                StatusCode::RANGE_NOT_SATISFIABLE,
                "RANGE_NOT_SATISFIABLE",
                "Requested byte range is outside file bounds",
            );
            if let Ok(v) = HeaderValue::from_str(&format!("bytes */{file_size}")) {
                resp.headers_mut().insert(header::CONTENT_RANGE, v);
            }
            return resp;
        };
        let len = end - start + 1;
        let body = if *method == Method::HEAD {
            Body::empty()
        } else {
            let mut file = match File::open(path).await {
                Ok(f) => f,
                Err(_) => {
                    return json_error(
                        StatusCode::NOT_FOUND,
                        "MEDIA_FILE_MISSING",
                        "Unable to open media file",
                    );
                }
            };
            if file.seek(std::io::SeekFrom::Start(start)).await.is_err() {
                return json_error(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "SEEK_FAILED",
                    "Unable to seek media file",
                );
            }
            Body::from_stream(ChunkedRevocableStream {
                file,
                remaining: len,
                cancel_rx,
                buf: Vec::with_capacity(STREAM_CHUNK_BYTES),
            })
        };
        return Response::builder()
            .status(StatusCode::PARTIAL_CONTENT)
            .header(header::CONTENT_TYPE, mime)
            .header(header::ACCEPT_RANGES, "bytes")
            .header(header::CONTENT_LENGTH, len.to_string())
            .header(
                header::CONTENT_RANGE,
                format!("bytes {start}-{end}/{file_size}"),
            )
            .body(body)
            .unwrap();
    }

    let body = if *method == Method::HEAD {
        Body::empty()
    } else {
        let file = match File::open(path).await {
            Ok(f) => f,
            Err(_) => {
                return json_error(
                    StatusCode::NOT_FOUND,
                    "MEDIA_FILE_MISSING",
                    "Unable to open media file",
                );
            }
        };
        Body::from_stream(ChunkedRevocableStream {
            file,
            remaining: file_size,
            cancel_rx,
            buf: Vec::with_capacity(STREAM_CHUNK_BYTES),
        })
    };

    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, mime)
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::CONTENT_LENGTH, file_size.to_string())
        .body(body)
        .unwrap()
}
