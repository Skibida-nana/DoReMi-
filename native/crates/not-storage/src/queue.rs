use std::collections::VecDeque;

use not_core::playback::RepeatMode;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::{connection::StorageDb, guard::StorageError, identity::resolve_track_source};

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum QueueEntryOrigin {
    Context,
    PlayNext,
    Manual,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QueueEntryDto {
    pub queue_entry_id: String,
    pub track_id: String,
    pub source_id: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub duration_ms: Option<i64>,
    pub origin: QueueEntryOrigin,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QueueContextDto {
    pub context_id: String,
    pub kind: String,
    pub label: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QueueStateDto {
    pub generation: u64,
    pub context: Option<QueueContextDto>,
    pub current: Option<QueueEntryDto>,
    pub upcoming: Vec<QueueEntryDto>,
    pub history: Vec<QueueEntryDto>,
    pub shuffle: bool,
    pub repeat_mode: RepeatMode,
    pub remaining_replays: u8,
}

#[derive(Default)]
pub struct QueueAuthority {
    generation: u64,
    context: Option<QueueContextDto>,
    current: Option<QueueEntryDto>,
    upcoming: VecDeque<QueueEntryDto>,
    history: VecDeque<QueueEntryDto>,
    shuffle: bool,
    repeat_mode: RepeatMode,
    remaining_replays: u8,
    rng_state: u64,
}

impl QueueAuthority {
    pub fn new() -> Self {
        Self {
            rng_state: 0x9E37_79B9_7F4A_7C15,
            ..Default::default()
        }
    }

    fn next_rand(&mut self, bound: usize) -> usize {
        if bound <= 1 {
            return 0;
        }
        let mut x = self.rng_state;
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        self.rng_state = x;
        (x as usize) % bound
    }

    fn fetch_entry(
        db: &StorageDb,
        track_id: &str,
        origin: QueueEntryOrigin,
    ) -> Result<QueueEntryDto, StorageError> {
        db.with_conn(|conn| {
            conn.query_row(
                "SELECT
                    t.id,
                    COALESCE(ti.source_id, 'local'),
                    COALESCE(NULLIF(TRIM(m.title_override), ''), t.title),
                    COALESCE(NULLIF(TRIM(m.artist_override), ''), NULLIF(TRIM(t.artist), ''), 'Unknown Artist'),
                    COALESCE(NULLIF(TRIM(m.album_override), ''), NULLIF(TRIM(t.album), ''), 'Unknown Album'),
                    t.duration_ms
                 FROM tracks t
                 LEFT JOIN track_metadata_overrides m ON m.track_id = t.id
                 LEFT JOIN track_identities ti ON ti.track_id = t.id
                 WHERE t.id = ?1",
                [track_id],
                |r| {
                    Ok(QueueEntryDto {
                        queue_entry_id: Uuid::new_v4().to_string(),
                        track_id: r.get(0)?,
                        source_id: r.get(1)?,
                        title: r.get(2)?,
                        artist: r.get(3)?,
                        album: r.get(4)?,
                        duration_ms: r.get(5)?,
                        origin,
                    })
                },
            )
            .map_err(|_| StorageError::NotFound(format!("Track not found for queue: {track_id}")))
        })
    }

    pub fn snapshot(&self) -> QueueStateDto {
        QueueStateDto {
            generation: self.generation,
            context: self.context.clone(),
            current: self.current.clone(),
            upcoming: self.upcoming.iter().cloned().collect(),
            history: self.history.iter().cloned().collect(),
            shuffle: self.shuffle,
            repeat_mode: self.repeat_mode,
            remaining_replays: self.remaining_replays,
        }
    }

    pub fn play_context(
        &mut self,
        db: &StorageDb,
        context: QueueContextDto,
        track_ids: &[String],
        start_index: usize,
    ) -> Result<QueueStateDto, StorageError> {
        if track_ids.is_empty() {
            return Err(StorageError::InvalidInput("EMPTY_QUEUE_CONTEXT".into()));
        }
        let idx = start_index.min(track_ids.len() - 1);
        let current = Self::fetch_entry(db, &track_ids[idx], QueueEntryOrigin::Context)?;

        let mut remaining: Vec<QueueEntryDto> = Vec::new();
        for (i, tid) in track_ids.iter().enumerate() {
            if i == idx {
                continue;
            }
            if i > idx || self.shuffle {
                if let Ok(entry) = Self::fetch_entry(db, tid, QueueEntryOrigin::Context) {
                    remaining.push(entry);
                }
            }
        }
        if self.shuffle && remaining.len() > 1 {
            for i in (1..remaining.len()).rev() {
                let j = self.next_rand(i + 1);
                remaining.swap(i, j);
            }
        }

        self.generation += 1;
        self.context = Some(context);
        self.current = Some(current);
        self.upcoming = remaining.into_iter().collect();
        self.history.clear();
        self.reset_replays_for_track();
        Ok(self.snapshot())
    }

    pub fn enqueue_play_next(
        &mut self,
        db: &StorageDb,
        track_id: &str,
    ) -> Result<QueueStateDto, StorageError> {
        let entry = Self::fetch_entry(db, track_id, QueueEntryOrigin::PlayNext)?;
        self.generation += 1;
        if self.current.is_none() {
            self.current = Some(entry);
        } else {
            // Play Next inserts right at the front of upcoming (LIFO)
            self.upcoming.push_front(entry);
        }
        Ok(self.snapshot())
    }

    pub fn enqueue_manual(
        &mut self,
        db: &StorageDb,
        track_id: &str,
    ) -> Result<QueueStateDto, StorageError> {
        let entry = Self::fetch_entry(db, track_id, QueueEntryOrigin::Manual)?;
        self.generation += 1;
        if self.current.is_none() {
            self.current = Some(entry);
        } else {
            self.upcoming.push_back(entry);
        }
        Ok(self.snapshot())
    }

    pub fn remove_upcoming(&mut self, queue_entry_id: &str) -> QueueStateDto {
        self.generation += 1;
        self.upcoming.retain(|e| e.queue_entry_id != queue_entry_id);
        self.snapshot()
    }

    pub fn reorder_upcoming(&mut self, from_index: usize, to_index: usize) -> QueueStateDto {
        if from_index < self.upcoming.len() && to_index < self.upcoming.len() && from_index != to_index {
            if let Some(item) = self.upcoming.remove(from_index) {
                self.upcoming.insert(to_index, item);
                self.generation += 1;
            }
        }
        self.snapshot()
    }

    pub fn clear_upcoming(&mut self) -> QueueStateDto {
        self.generation += 1;
        self.upcoming.clear();
        self.snapshot()
    }

    pub fn set_shuffle(&mut self, shuffle: bool) -> QueueStateDto {
        self.shuffle = shuffle;
        self.generation += 1;
        if shuffle && self.upcoming.len() > 1 {
            let mut vec: Vec<QueueEntryDto> = self.upcoming.drain(..).collect();
            for i in (1..vec.len()).rev() {
                let j = self.next_rand(i + 1);
                vec.swap(i, j);
            }
            self.upcoming = vec.into_iter().collect();
        }
        self.snapshot()
    }

    pub fn set_repeat_mode(&mut self, mode: RepeatMode) -> QueueStateDto {
        self.repeat_mode = mode;
        self.reset_replays_for_track();
        self.generation += 1;
        self.snapshot()
    }

    fn reset_replays_for_track(&mut self) {
        self.remaining_replays = match self.repeat_mode {
            RepeatMode::Once => 1,
            RepeatMode::Twice => 2,
            _ => 0,
        };
    }

    pub fn advance_next(&mut self, auto_ended: bool) -> Option<QueueEntryDto> {
        if auto_ended {
            if self.repeat_mode == RepeatMode::One {
                return self.current.clone();
            }
            if matches!(self.repeat_mode, RepeatMode::Once | RepeatMode::Twice)
                && self.remaining_replays > 0
            {
                self.remaining_replays -= 1;
                return self.current.clone();
            }
        }

        if let Some(next) = self.upcoming.pop_front() {
            if let Some(prev) = self.current.take() {
                self.history.push_back(prev);
                while self.history.len() > 100 {
                    self.history.pop_front();
                }
            }
            self.current = Some(next.clone());
            self.reset_replays_for_track();
            self.generation += 1;
            return Some(next);
        }

        if self.repeat_mode == RepeatMode::All && !self.history.is_empty() {
            let mut recycled: VecDeque<QueueEntryDto> = self.history.drain(..).collect();
            if let Some(cur) = self.current.take() {
                recycled.push_back(cur);
            }
            if let Some(first) = recycled.pop_front() {
                self.current = Some(first.clone());
                self.upcoming = recycled;
                self.reset_replays_for_track();
                self.generation += 1;
                return Some(first);
            }
        }

        None
    }

    pub fn step_previous(&mut self) -> Option<QueueEntryDto> {
        let prev = self.history.pop_back()?;
        if let Some(cur) = self.current.take() {
            self.upcoming.push_front(cur);
        }
        self.current = Some(prev.clone());
        self.reset_replays_for_track();
        self.generation += 1;
        Some(prev)
    }

    /// Resolves the current track's playable local file path from `StorageDb` at playback time.
    pub fn resolve_current_playable_path(
        &self,
        db: &StorageDb,
    ) -> Result<Option<String>, StorageError> {
        let Some(cur) = &self.current else {
            return Ok(None);
        };
        let resolved = resolve_track_source(db, &cur.track_id)?;
        if resolved.availability == "available" {
            Ok(resolved.local_path)
        } else {
            Ok(None)
        }
    }

    pub fn restore_state(&mut self, state: QueueStateDto) {
        self.generation = self.generation.max(state.generation) + 1;
        self.context = state.context;
        self.current = state.current;
        self.upcoming = state.upcoming.into_iter().collect();
        self.history = state.history.into_iter().collect();
        self.shuffle = state.shuffle;
        self.repeat_mode = state.repeat_mode;
        self.remaining_replays = state.remaining_replays;
    }
}
