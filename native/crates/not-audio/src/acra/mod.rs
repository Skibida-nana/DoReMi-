pub mod analyzer;
pub mod converter;
pub mod spectrum;

pub use analyzer::{AnalyzeError, AnalyzeReport, analyze_file};
pub use converter::{
    ConvertError, ConvertProgress, ConvertResult, ConvertTargetFormat, convert_file,
};
pub use spectrum::{
    SPECTROGRAM_BINS, SPECTROGRAM_FRAMES, SpectrumAnalysisReport, SpectrumAnalyzeOptions,
    analyze_spectrum_file,
};
