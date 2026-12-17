import type {
  ListeningPersonalityId,
  ListeningPersonalityResult,
  RecapPlaylistDefinition,
  RecapSmartPlaylistKind,
  RecapSnapshot,
  RecapStatisticsResult,
  RecapStoryCard,
} from '../contracts/recap';

export const RECAP_SCHEMA_VERSION = 1;
export const RECAP_ENGINE_VERSION = '1.0.0';

const PERSONALITY_META: Record<
  ListeningPersonalityId,
  { title: string; titleVi: string; tagline: string }
> = {
  explorer: {
    title: 'THE EXPLORER',
    titleVi: 'NGƯỜI KHAI PHÁ',
    tagline: 'Luôn tìm kiếm những thanh âm và nghệ sĩ mới.',
  },
  loyalist: {
    title: 'THE LOYALIST',
    titleVi: 'NGƯỜI TRUNG THÀNH',
    tagline: 'Gắn bó sâu sắc với những nghệ sĩ tâm giao.',
  },
  'album-collector': {
    title: 'THE ALBUM COLLECTOR',
    titleVi: 'NGƯỜI SƯU TẦM ALBUM',
    tagline: 'Thưởng thức âm nhạc trọn vẹn theo từng đĩa nhạc.',
  },
  repeater: {
    title: 'THE REPEATER',
    titleVi: 'TÍN ĐỒ NGHE LẠI',
    tagline: 'Khi đã chạm đúng nốt nhạc, nghe lại hàng chục lần vẫn mới.',
  },
  'night-listener': {
    title: 'THE NIGHT LISTENER',
    titleVi: 'NGƯỜI NGHE ĐÊM KHUYA',
    tagline: 'Âm nhạc vang lên rõ nét nhất khi thành phố đã ngủ yên.',
  },
  'genre-nomad': {
    title: 'THE GENRE NOMAD',
    titleVi: 'LỮ KHÁCH ĐA THỂ LOẠI',
    tagline: 'Tự do du hành qua nhiều dòng nhạc khác nhau.',
  },
  audiophile: {
    title: 'THE AUDIOPHILE',
    titleVi: 'TÍN ĐỒ NGUYÊN BẢN',
    tagline: 'Ưu tiên từng bit âm thanh Lossless & Hi-Res thuần khiết.',
  },
  'all-rounder': {
    title: 'THE ALL-ROUNDER',
    titleVi: 'NGƯỜI NGHE CÂN BẰNG',
    tagline: 'Nhịp nghe hài hòa giữa khám phá mới và những bản quen.',
  },
};

export function evaluateListeningPersonality(
  stats: RecapStatisticsResult,
): ListeningPersonalityResult {
  const minQualifiedPlays = 10 as const;
  const minMinutes = 60 as const;

  if (stats.core.qualifiedPlays < minQualifiedPlays || stats.core.totalMinutes < minMinutes) {
    return {
      eligible: false,
      id: null,
      title: 'INSUFFICIENT HISTORY',
      titleVi: 'CHƯA ĐỦ DỮ LIỆU',
      tagline: 'Cần thêm lịch sử nghe để xác định chân dung âm nhạc.',
      explanation: `Cần tối thiểu ${minQualifiedPlays} lượt nghe hợp lệ và ${minMinutes} phút nghe thực tế (hiện có ${stats.core.qualifiedPlays} lượt / ${stats.core.totalMinutes} phút).`,
      scoreBreakdown: {},
      minimumThresholds: { minQualifiedPlays, minMinutes },
    };
  }

  const totalMs = Math.max(1, stats.core.totalListenedMs);
  const lateNightShare = (stats.habits.timeOfDay.lateNightMs / totalMs) * 100;
  const losslessKnownMs = stats.audiophile.losslessMs + stats.audiophile.lossyMs;
  const knownLosslessShare = losslessKnownMs > 0 ? (stats.audiophile.losslessMs / losslessKnownMs) * 100 : 0;

  const scores: Record<ListeningPersonalityId, number> = {
    explorer:
      stats.discovery.coverageSufficient && stats.core.uniqueArtists >= 5
        ? Math.round(stats.habits.trackDiversityRatio * 55 + Math.min(45, stats.discovery.newlyEncounteredArtists * 3))
        : 0,
    loyalist:
      stats.topArtists.length > 0 && stats.core.uniqueArtists >= 2
        ? Math.round(stats.habits.artistConcentrationPct * 1.15)
        : 0,
    'album-collector':
      stats.core.uniqueAlbums >= 4
        ? Math.round(Math.min(100, stats.core.uniqueAlbums * 4 + stats.habits.albumExplorationRatio * 35))
        : 0,
    repeater:
      stats.core.mostRepeatedTrack && stats.core.mostRepeatedTrack.qualifiedPlays >= 4
        ? Math.round(Math.min(100, stats.habits.repeatRatio * 22 + stats.core.mostRepeatedTrack.qualifiedPlays * 2.5))
        : 0,
    'night-listener': lateNightShare >= 30 ? Math.round(lateNightShare * 1.35) : 0,
    'genre-nomad':
      stats.topGenres.length >= 4 && stats.coverage.metadataCompleteness.genrePct >= 40
        ? Math.round(Math.min(100, stats.topGenres.length * 11))
        : 0,
    audiophile:
      losslessKnownMs > 0 && stats.coverage.metadataCompleteness.codecPct >= 40 && knownLosslessShare >= 65
        ? Math.round(knownLosslessShare * 0.9 + Math.min(15, stats.audiophile.hiResPctOfTotal * 0.3))
        : 0,
    'all-rounder': 42,
  };

  const orderedIds: ListeningPersonalityId[] = [
    'audiophile',
    'night-listener',
    'explorer',
    'loyalist',
    'repeater',
    'album-collector',
    'genre-nomad',
    'all-rounder',
  ];

  let selectedId: ListeningPersonalityId = 'all-rounder';
  let bestScore = scores['all-rounder'];
  for (const id of orderedIds) {
    if (scores[id] > bestScore) {
      bestScore = scores[id];
      selectedId = id;
    }
  }

  const meta = PERSONALITY_META[selectedId];
  let explanation = '';
  switch (selectedId) {
    case 'audiophile':
      explanation = `${stats.audiophile.losslessPct}% tổng thời lượng là Lossless (${stats.audiophile.hiResPctOfTotal}% Hi-Res).`;
      break;
    case 'night-listener':
      explanation = `${Math.round(lateNightShare)}% thời lượng nghe diễn ra trong khung giờ đêm khuya (23:00–05:59).`;
      break;
    case 'explorer':
      explanation = `Bạn đã nghe ${stats.core.uniqueTracks} bài hát từ ${stats.core.uniqueArtists} nghệ sĩ khác nhau.`;
      break;
    case 'loyalist':
      explanation = `Nghệ sĩ đứng đầu chiếm ${stats.habits.artistConcentrationPct}% tổng thời lượng nghe của bạn.`;
      break;
    case 'repeater':
      explanation = `Bài hát nghe nhiều nhất đạt ${stats.core.mostRepeatedTrack?.qualifiedPlays ?? 0} lượt nghe hợp lệ (tỷ lệ lặp ${stats.habits.repeatRatio}x).`;
      break;
    case 'album-collector':
      explanation = `Bạn đã khám phá trọn vẹn ${stats.core.uniqueAlbums} album khác nhau trong giai đoạn này.`;
      break;
    case 'genre-nomad':
      explanation = `Âm nhạc của bạn trải dài qua ${stats.topGenres.length} thể loại được gắn nhãn.`;
      break;
    default:
      explanation = `Nhịp nghe cân bằng qua ${stats.core.uniqueTracks} bài hát, ${stats.core.uniqueArtists} nghệ sĩ và ${stats.core.activeDays} ngày nghe nhạc.`;
      break;
  }

  return {
    eligible: true,
    id: selectedId,
    title: meta.title,
    titleVi: meta.titleVi,
    tagline: meta.tagline,
    explanation,
    scoreBreakdown: scores,
    minimumThresholds: { minQualifiedPlays, minMinutes },
  };
}

export function buildRecapPlaylistDefinitions(
  stats: RecapStatisticsResult,
): RecapPlaylistDefinition[] {
  const availableTracks = stats.topTracks.filter((t) => t.available);
  const unavailableCount = stats.topTracks.length - availableTracks.length;
  const defs: RecapPlaylistDefinition[] = [];

  if (availableTracks.length === 0) {
    return defs;
  }

  const addDef = (
    kind: RecapSmartPlaylistKind,
    name: string,
    description: string,
    tracks: typeof availableTracks,
  ) => {
    if (tracks.length === 0) return;
    defs.push({
      kind,
      name,
      description,
      trackIds: tracks.map((t) => t.sourceTrackId),
      unavailableSkippedCount: unavailableCount,
    });
  };

  addDef(
    'top-songs',
    `NỐT Recap · Top Bài Hát (${stats.period.label})`,
    `Những ca khúc nghe nhiều nhất trong ${stats.period.labelVi}.`,
    availableTracks.slice(0, 25),
  );

  addDef(
    'top-100',
    `NỐT Recap · Top 100 (${stats.period.label})`,
    `Tối đa 100 bài hát nổi bật nhất trong ${stats.period.labelVi} (hiện có ${Math.min(100, availableTracks.length)} bài).`,
    availableTracks.slice(0, 100),
  );

  if (stats.period.type === 'monthly') {
    addDef(
      'monthly-favorites',
      `Nhạc Yêu Thích ${stats.period.labelVi}`,
      `Tuyển tập những bản thu nổi bật nhất của ${stats.period.labelVi}.`,
      availableTracks.slice(0, 30),
    );
  } else if (stats.period.type === 'seasonal') {
    addDef(
      'seasonal-favorites',
      `Nhạc Yêu Thích ${stats.period.labelVi}`,
      `Tuyển tập mùa âm nhạc ${stats.period.labelVi}.`,
      availableTracks.slice(0, 40),
    );
  } else if (stats.period.type === 'yearly') {
    addDef(
      'yearly-favorites',
      `Nhạc Yêu Thích ${stats.period.labelVi}`,
      `Dấu ấn âm nhạc ${stats.period.labelVi}.`,
      availableTracks.slice(0, 50),
    );
  }

  const repeated = [...availableTracks]
    .filter((t) => t.qualifiedPlays >= 2)
    .sort((a, b) => b.repeatCount - a.repeatCount || b.qualifiedPlays - a.qualifiedPlays)
    .slice(0, 25);
  addDef(
    'most-repeated',
    `Nghe Lặp Nhiều Nhất (${stats.period.label})`,
    `Những giai điệu được phát đi phát lại nhiều nhất.`,
    repeated,
  );

  const hifi = availableTracks.filter((t) => t.isLossless || t.isHiRes).slice(0, 40);
  addDef(
    'high-fidelity-favorites',
    `Lossless & Hi-Res Tuyển Chọn (${stats.period.label})`,
    `Những bản thu chất lượng nguyên bản được nghe nhiều nhất.`,
    hifi,
  );

  addDef(
    'recap-soundtrack',
    `Your Soundtrack · ${stats.period.label}`,
    `Nhạc nền cá nhân tổng hợp từ ${stats.period.labelVi}.`,
    availableTracks.slice(0, 30),
  );

  return defs;
}

export function buildRecapStories(
  stats: RecapStatisticsResult,
  personality: ListeningPersonalityResult,
  playlists: RecapPlaylistDefinition[],
): RecapStoryCard[] {
  const candidates: Array<Omit<RecapStoryCard, 'index' | 'total'>> = [];

  candidates.push({
    id: 'cover',
    type: 'cover',
    eyebrow: 'nốt. · MỘT NĂM. VẠN NỐT NHẠC.',
    heading: stats.period.type === 'yearly' ? `YOUR ${stats.period.label} IN MUSIC` : 'YOUR SOUNDTRACK',
    subtitle: stats.period.labelVi,
    accentVariant: 'burnt-orange',
    eligibilityMet: true,
    exportEligible: true,
    artworkTrackIds: stats.topTracks.slice(0, 4).map((t) => t.artworkTrackId),
    metricPayload: {
      periodLabel: stats.period.labelVi,
      isPartialPeriod: stats.period.isPartialPeriod,
    },
  });

  if (stats.core.totalListenedMs > 0 || stats.core.qualifiedPlays > 0) {
    candidates.push({
      id: 'year-in-review',
      type: 'year-in-review',
      eyebrow: 'TỔNG QUAN',
      heading: `${stats.core.totalMinutes.toLocaleString('vi-VN')} PHÚT`,
      subtitle: `${stats.core.qualifiedPlays} lượt nghe hợp lệ · ${stats.core.uniqueTracks} bài hát · ${stats.core.activeDays} ngày nghe nhạc`,
      accentVariant: 'burnt-orange',
      eligibilityMet: true,
      exportEligible: true,
      artworkTrackIds: [],
      metricPayload: {
        totalMinutes: stats.core.totalMinutes,
        totalHours: stats.core.totalHours,
        qualifiedPlays: stats.core.qualifiedPlays,
        uniqueTracks: stats.core.uniqueTracks,
        uniqueArtists: stats.core.uniqueArtists,
        activeDays: stats.core.activeDays,
      },
    });
  }

  if (stats.topTracks[0]) {
    const top1 = stats.topTracks[0];
    candidates.push({
      id: 'number-one-track',
      type: 'number-one-track',
      eyebrow: 'CA KHÚC SỐ 01',
      heading: top1.title,
      subtitle: `${top1.artist} · ${top1.qualifiedPlays} lượt nghe (${Math.round(top1.listenedMs / 60_000)} phút)`,
      accentVariant: 'crimson',
      eligibilityMet: true,
      exportEligible: true,
      artworkTrackIds: [top1.artworkTrackId],
      metricPayload: {
        title: top1.title,
        artist: top1.artist,
        qualifiedPlays: top1.qualifiedPlays,
        minutes: Math.round(top1.listenedMs / 60_000),
      },
    });
  }

  if (stats.topTracks.length >= 2) {
    candidates.push({
      id: 'top-tracks',
      type: 'top-tracks',
      eyebrow: 'BẢNG XẾP HẠNG BÀI HÁT',
      heading: 'TOP 5 CA KHÚC',
      subtitle: stats.period.labelVi,
      accentVariant: 'burnt-orange',
      eligibilityMet: true,
      exportEligible: true,
      artworkTrackIds: stats.topTracks.slice(0, 5).map((t) => t.artworkTrackId),
      metricPayload: { count: Math.min(5, stats.topTracks.length) },
      rankingPayload: stats.topTracks.slice(0, 5).map((t, i) => ({
        rank: i + 1,
        title: t.title,
        subtitle: t.artist,
        valueLabel: `${t.qualifiedPlays} lượt`,
        artworkTrackId: t.artworkTrackId,
      })),
    });
  }

  if (stats.topArtists[0]) {
    const a1 = stats.topArtists[0];
    candidates.push({
      id: 'number-one-artist',
      type: 'number-one-artist',
      eyebrow: 'NGHỆ SĨ SỐ 01',
      heading: a1.artistName,
      subtitle: `${a1.qualifiedPlays} lượt nghe · ${Math.round(a1.listenedMs / 60_000)} phút · ${a1.uniqueTracks} bài hát`,
      accentVariant: 'gold',
      eligibilityMet: true,
      exportEligible: true,
      artworkTrackIds: a1.artworkTrackId ? [a1.artworkTrackId] : [],
      metricPayload: {
        artistName: a1.artistName,
        qualifiedPlays: a1.qualifiedPlays,
        minutes: Math.round(a1.listenedMs / 60_000),
      },
    });
  }

  if (stats.topArtists.length >= 2) {
    candidates.push({
      id: 'top-artists',
      type: 'top-artists',
      eyebrow: 'NGHỆ SĨ NỔI BẬT',
      heading: 'TOP 5 NGHỆ SĨ',
      subtitle: `${stats.core.uniqueArtists} nghệ sĩ trong giai đoạn`,
      accentVariant: 'slate-blue',
      eligibilityMet: true,
      exportEligible: true,
      artworkTrackIds: stats.topArtists
        .slice(0, 5)
        .map((a) => a.artworkTrackId)
        .filter((id): id is string => Boolean(id)),
      metricPayload: { uniqueArtists: stats.core.uniqueArtists },
      rankingPayload: stats.topArtists.slice(0, 5).map((a, i) => ({
        rank: i + 1,
        title: a.artistName,
        subtitle: `${a.uniqueTracks} bài`,
        valueLabel: `${Math.round(a.listenedMs / 60_000)} phút`,
        artworkTrackId: a.artworkTrackId,
      })),
    });
  }

  if (stats.topAlbums.length > 0) {
    candidates.push({
      id: 'top-albums',
      type: 'top-albums',
      eyebrow: 'ĐĨA NHẠC ĐỒNG HÀNH',
      heading: 'TOP ALBUM',
      subtitle: `${stats.core.uniqueAlbums} album đã nghe`,
      accentVariant: 'lavender',
      eligibilityMet: true,
      exportEligible: true,
      artworkTrackIds: stats.topAlbums
        .slice(0, 5)
        .map((a) => a.artworkTrackId)
        .filter((id): id is string => Boolean(id)),
      metricPayload: { uniqueAlbums: stats.core.uniqueAlbums },
      rankingPayload: stats.topAlbums.slice(0, 5).map((a, i) => ({
        rank: i + 1,
        title: a.albumTitle,
        subtitle: a.artistName ?? 'Nhiều nghệ sĩ',
        valueLabel: `${a.qualifiedPlays} lượt`,
        artworkTrackId: a.artworkTrackId,
      })),
    });
  }

  if (stats.topGenres.length > 0) {
    candidates.push({
      id: 'top-genres',
      type: 'top-genres',
      eyebrow: 'SẮC THÁI ÂM NHẠC',
      heading: 'TOP THỂ LOẠI',
      subtitle: `${stats.topGenres.length} thể loại được ghi nhận`,
      accentVariant: 'sage',
      eligibilityMet: true,
      exportEligible: true,
      artworkTrackIds: [],
      metricPayload: { genreCount: stats.topGenres.length },
      rankingPayload: stats.topGenres.slice(0, 5).map((g, i) => ({
        rank: i + 1,
        title: g.genre,
        valueLabel: `${g.pctOfTaggedMs}%`,
      })),
    });
  }

  if (stats.topMoods.length > 0) {
    candidates.push({
      id: 'top-moods',
      type: 'top-moods',
      eyebrow: 'TÂM TRẠNG TỪ METADATA',
      heading: 'TOP MOODS',
      subtitle: 'Dựa trên thẻ mood có sẵn trong thư viện',
      accentVariant: 'lavender',
      eligibilityMet: true,
      exportEligible: true,
      artworkTrackIds: [],
      metricPayload: {},
      rankingPayload: stats.topMoods.slice(0, 5).map((m, i) => ({
        rank: i + 1,
        title: m.mood,
        valueLabel: `${m.qualifiedPlays} lượt`,
      })),
    });
  }

  if (stats.discovery.coverageSufficient && (stats.discovery.newlyEncounteredArtists > 0 || stats.discovery.topDecade)) {
    candidates.push({
      id: 'music-discovery',
      type: 'music-discovery',
      eyebrow: 'KHÁM PHÁ MỚI TRONG NỐT',
      heading: `${stats.discovery.newlyEncounteredArtists} NGHỆ SĨ MỚI`,
      subtitle: stats.discovery.topDecade
        ? `Lần đầu ghi nhận trong NỐT · Thập niên nổi bật: ${stats.discovery.topDecade.decade}s`
        : 'Lần đầu ghi nhận trong lịch sử nghe của bạn',
      accentVariant: 'gold',
      eligibilityMet: true,
      exportEligible: true,
      artworkTrackIds: [],
      metricPayload: {
        newlyArtists: stats.discovery.newlyEncounteredArtists,
        newlyAlbums: stats.discovery.newlyEncounteredAlbums,
        newlyTracks: stats.discovery.newlyEncounteredTracks,
        topDecade: stats.discovery.topDecade?.decade ?? null,
      },
    });
  }

  if (stats.core.activeDays > 0) {
    candidates.push({
      id: 'listening-habits',
      type: 'listening-habits',
      eyebrow: 'NHỊP ĐIỆU NGHE NHẠC',
      heading:
        stats.core.mostActiveHour !== null
          ? `KHUNG GIỜ VÀNG ${String(stats.core.mostActiveHour).padStart(2, '0')}:00`
          : `${stats.core.longestStreakDays} NGÀY LIÊN TIẾP`,
      subtitle: `Chuỗi dài nhất: ${stats.core.longestStreakDays} ngày · Ngày nghe nhiều nhất: ${stats.core.mostActiveDate ?? '—'}`,
      accentVariant: 'slate-blue',
      eligibilityMet: true,
      exportEligible: true,
      artworkTrackIds: [],
      metricPayload: {
        mostActiveHour: stats.core.mostActiveHour,
        longestStreakDays: stats.core.longestStreakDays,
        mostActiveDate: stats.core.mostActiveDate,
        mostActiveDateMinutes: Math.round(stats.core.mostActiveDateMs / 60_000),
      },
    });
  }

  if (personality.eligible) {
    candidates.push({
      id: 'listening-personality',
      type: 'listening-personality',
      eyebrow: 'CHÂN DUNG NGHE NHẠC',
      heading: personality.title,
      subtitle: `${personality.titleVi} — ${personality.explanation}`,
      accentVariant: 'burnt-orange',
      eligibilityMet: true,
      exportEligible: true,
      artworkTrackIds: [],
      metricPayload: {
        personalityId: personality.id,
        titleVi: personality.titleVi,
        tagline: personality.tagline,
      },
    });
  }

  if (stats.core.totalListenedMs > 0) {
    candidates.push({
      id: 'audiophile-recap',
      type: 'audiophile-recap',
      eyebrow: 'LISTEN IN HIGH FIDELITY',
      heading: `${stats.audiophile.losslessPct}% LOSSLESS`,
      subtitle: `Hi-Res: ${stats.audiophile.hiResPctOfTotal}% · Codec chính: ${stats.audiophile.topCodec ?? 'Không rõ'} · Bit-Perfect xác minh: ${Math.round(stats.audiophile.verifiedBitPerfectMs / 60_000)} phút`,
      accentVariant: 'crimson',
      eligibilityMet: true,
      exportEligible: true,
      artworkTrackIds: [],
      metricPayload: {
        losslessPct: stats.audiophile.losslessPct,
        lossyPct: stats.audiophile.lossyPct,
        unknownQualityPct: stats.audiophile.unknownQualityPct,
        hiResPct: stats.audiophile.hiResPctOfTotal,
        topCodec: stats.audiophile.topCodec,
        verifiedBitPerfectMinutes: Math.round(stats.audiophile.verifiedBitPerfectMs / 60_000),
      },
    });
  }

  if (stats.audiophile.sourceDistribution.length > 0) {
    candidates.push({
      id: 'sources-devices',
      type: 'sources-devices',
      eyebrow: 'NGUỒN NHẠC & THIẾT BỊ',
      heading: 'HỆ SINH THÁI NGHE',
      subtitle: `Ngõ ra ưu tiên: ${stats.audiophile.topOutputMode ?? 'unknown'}`,
      accentVariant: 'sage',
      eligibilityMet: true,
      exportEligible: true,
      artworkTrackIds: [],
      metricPayload: {},
      rankingPayload: stats.audiophile.sourceDistribution.map((s, i) => ({
        rank: i + 1,
        title: s.sourceType.toUpperCase(),
        valueLabel: `${s.pct}% (${Math.round(s.listenedMs / 60_000)} phút)`,
      })),
    });
  }

  if (playlists.length > 0) {
    candidates.push({
      id: 'recap-playlist',
      type: 'recap-playlist',
      eyebrow: 'DANH SÁCH PHÁT TỰ ĐỘNG',
      heading: 'YOUR RECAP PLAYLISTS',
      subtitle: `${playlists.length} playlist sẵn sàng lưu vào Thư viện`,
      accentVariant: 'gold',
      eligibilityMet: true,
      exportEligible: false,
      artworkTrackIds: stats.topTracks.slice(0, 4).map((t) => t.artworkTrackId),
      metricPayload: { playlistCount: playlists.length },
    });
  }

  candidates.push({
    id: 'final-summary',
    type: 'final-summary',
    eyebrow: 'nốt. · YOUR SOUNDTRACK',
    heading: stats.period.labelVi.toUpperCase(),
    subtitle: `${stats.core.totalMinutes.toLocaleString('vi-VN')} phút · ${stats.core.qualifiedPlays} lượt nghe · ${stats.audiophile.losslessPct}% Lossless`,
    accentVariant: 'burnt-orange',
    eligibilityMet: true,
    exportEligible: true,
    artworkTrackIds: stats.topTracks.slice(0, 3).map((t) => t.artworkTrackId),
    metricPayload: {
      totalMinutes: stats.core.totalMinutes,
      qualifiedPlays: stats.core.qualifiedPlays,
      losslessPct: stats.audiophile.losslessPct,
      topTrack: stats.topTracks[0]?.title ?? '—',
      topArtist: stats.topArtists[0]?.artistName ?? '—',
    },
  });

  const capped = candidates.slice(0, 20);
  return capped.map((card, index) => ({
    ...card,
    index,
    total: capped.length,
  }));
}

export function generateRecapSnapshot(
  stats: RecapStatisticsResult,
  options?: { isSyntheticPreview?: boolean; now?: Date },
): RecapSnapshot {
  const personality = evaluateListeningPersonality(stats);
  const playlistDefinitions = buildRecapPlaylistDefinitions(stats);
  const stories = buildRecapStories(stats, personality, playlistDefinitions);
  return {
    recapId:
      typeof globalThis !== 'undefined' && typeof globalThis.crypto?.randomUUID === 'function'
        ? globalThis.crypto.randomUUID()
        : `recap-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    schemaVersion: RECAP_SCHEMA_VERSION,
    engineVersion: RECAP_ENGINE_VERSION,
    generatedAt: (options?.now ?? new Date()).toISOString(),
    period: stats.period,
    coverage: stats.coverage,
    core: stats.core,
    habits: stats.habits,
    discovery: stats.discovery,
    audiophile: stats.audiophile,
    topTracks: stats.topTracks,
    topArtists: stats.topArtists,
    topAlbums: stats.topAlbums,
    topGenres: stats.topGenres,
    topMoods: stats.topMoods,
    personality,
    stories,
    playlistDefinitions,
    isSyntheticPreview: options?.isSyntheticPreview,
  };
}
