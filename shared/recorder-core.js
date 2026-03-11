(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
    return;
  }
  root.BossRecorderCore = factory();
})(typeof self !== 'undefined' ? self : globalThis, function () {
  function nowIso() {
    return new Date().toISOString();
  }

  function normalizeKeyword(keyword) {
    return String(keyword || '').trim();
  }

  function buildJobUrl(encryptJobId) {
    return `https://www.zhipin.com/job_detail/${encodeURIComponent(encryptJobId)}.html`;
  }

  function toOutputJob(job, detail, options = {}) {
    const info = detail?.zpData?.jobInfo || {};
    const brand = detail?.zpData?.brandComInfo || {};

    return {
      add_time: options.addTime || nowIso(),
      company_name: brand.brandName || job.brandName || '',
      hc_title: info.jobName || job.jobName || '',
      salary: job.salaryDesc || info.salaryDesc || '',
      full_jd: info.postDescription || '',
      job_url: buildJobUrl(job.encryptJobId || info.encryptId || ''),
    };
  }

  function createRecorderState() {
    return createRecorderStateForKeyword('');
  }

  function createRecorderStateForKeyword(keyword) {
    const timestamp = nowIso();
    return {
      lidToJob: {},
      lidToKeyword: {},
      keywordBuckets: {},
      keywordOrder: [normalizeKeyword(keyword)],
      currentKeyword: normalizeKeyword(keyword),
      startedAt: timestamp,
      updatedAt: timestamp,
      stats: {
        joblistSeen: 0,
        detailSeen: 0,
        savedCount: 0,
        lastSavedAt: null,
      },
    };
  }

  function buildOutputRecord(raw) {
    const addTime = nowIso();
    return {
      raw,
      extracted: toOutputJob(raw.listJob, raw.detail, { addTime }),
    };
  }

  function buildDownloadFilename(options = {}) {
    const outputFilename = String(options.outputFilename || 'boss_jobs_recorded.json').trim();
    const outputDir = String(options.outputDir || '').trim().replace(/\/+$/u, '');
    return outputDir ? `${outputDir}/${outputFilename}` : outputFilename;
  }

  function cloneBucket(bucket) {
    return {
      keyword: normalizeKeyword(bucket?.keyword || ''),
      meta: {
        saved_count: bucket?.meta?.saved_count || 0,
        started_at: bucket?.meta?.started_at || nowIso(),
        updated_at: bucket?.meta?.updated_at || bucket?.meta?.started_at || nowIso(),
      },
      records: Array.isArray(bucket?.records) ? bucket.records.slice() : [],
      seenJobUrls: { ...(bucket?.seenJobUrls || {}) },
    };
  }

  function ensureKeywordOrder(keywordOrder, keyword) {
    const normalizedKeyword = normalizeKeyword(keyword);
    const nextOrder = keywordOrder.slice();
    if (!nextOrder.includes(normalizedKeyword)) {
      nextOrder.push(normalizedKeyword);
    }
    return nextOrder;
  }

  function ensureBucket(state, keyword) {
    const normalizedKeyword = normalizeKeyword(keyword);
    if (state.keywordBuckets[normalizedKeyword]) {
      return state.keywordBuckets[normalizedKeyword];
    }

    const timestamp = nowIso();
    const bucket = {
      keyword: normalizedKeyword,
      meta: {
        saved_count: 0,
        started_at: timestamp,
        updated_at: timestamp,
      },
      records: [],
      seenJobUrls: {},
    };
    state.keywordBuckets[normalizedKeyword] = bucket;
    state.keywordOrder = ensureKeywordOrder(state.keywordOrder, normalizedKeyword);
    return bucket;
  }

  function sumSavedCount(keywordBuckets) {
    return Object.values(keywordBuckets || {}).reduce(function (count, bucket) {
      return count + (Array.isArray(bucket?.records) ? bucket.records.length : 0);
    }, 0);
  }

  function normalizeLegacyState(state) {
    const currentKeyword = normalizeKeyword(state?.currentKeyword || state?.keyword || '');
    const base = createRecorderStateForKeyword(currentKeyword);

    base.lidToJob = { ...(state?.lidToJob || {}) };
    base.lidToKeyword = { ...(state?.lidToKeyword || {}) };
    base.startedAt = state?.startedAt || base.startedAt;
    base.updatedAt = state?.updatedAt || base.updatedAt;
    base.stats = {
      ...base.stats,
      ...(state?.stats || {}),
    };

    if (Array.isArray(state?.keywordOrder)) {
      base.keywordOrder = state.keywordOrder.map(normalizeKeyword);
    }

    if (state?.keywordBuckets && typeof state.keywordBuckets === 'object') {
      for (const [keyword, bucket] of Object.entries(state.keywordBuckets)) {
        const normalizedKeyword = normalizeKeyword(keyword);
        const nextBucket = cloneBucket({
          ...bucket,
          keyword: normalizedKeyword,
        });
        nextBucket.meta.saved_count = nextBucket.records.length;
        base.keywordBuckets[normalizedKeyword] = nextBucket;
        base.keywordOrder = ensureKeywordOrder(base.keywordOrder, normalizedKeyword);
      }
    } else if (Array.isArray(state?.records)) {
      const fallbackKeyword = currentKeyword;
      for (const record of state.records) {
        const keywords = Array.isArray(record?.extracted?.keywords) && record.extracted.keywords.length > 0
          ? record.extracted.keywords
          : [fallbackKeyword];
        for (const keyword of keywords) {
          const normalizedKeyword = normalizeKeyword(keyword);
          const bucket = ensureBucket(base, normalizedKeyword);
          const jobUrl = record?.extracted?.job_url || '';
          if (jobUrl && bucket.seenJobUrls[jobUrl]) continue;
          if (jobUrl) bucket.seenJobUrls[jobUrl] = true;
          bucket.records.push({
            raw: record.raw,
            extracted: { ...record.extracted },
          });
          bucket.meta.saved_count = bucket.records.length;
          bucket.meta.updated_at = record?.extracted?.add_time || bucket.meta.updated_at;
        }
      }
    }

    if (!base.keywordOrder.length) {
      base.keywordOrder = [currentKeyword];
    }

    base.stats.savedCount = sumSavedCount(base.keywordBuckets);
    base.stats.lastSavedAt = state?.stats?.lastSavedAt || base.stats.lastSavedAt;
    return base;
  }

  function reduceCapturedPayload(state, payload) {
    const normalizedState = normalizeLegacyState(state);
    const next = {
      lidToJob: { ...normalizedState.lidToJob },
      lidToKeyword: { ...normalizedState.lidToKeyword },
      keywordBuckets: {},
      keywordOrder: normalizedState.keywordOrder.slice(),
      currentKeyword: normalizedState.currentKeyword,
      startedAt: normalizedState.startedAt,
      updatedAt: normalizedState.updatedAt,
      stats: { ...normalizedState.stats },
    };

    for (const [keyword, bucket] of Object.entries(normalizedState.keywordBuckets)) {
      next.keywordBuckets[keyword] = cloneBucket(bucket);
    }

    next.keywordOrder = ensureKeywordOrder(next.keywordOrder, next.currentKeyword);

    if (payload.kind === 'joblist') {
      const jobs = payload.data?.zpData?.jobList || [];
      const keyword = next.currentKeyword;
      ensureBucket(next, keyword);
      for (const job of jobs) {
        if (!job?.lid) continue;
        next.lidToJob[job.lid] = job;
        next.lidToKeyword[job.lid] = keyword;
      }
      next.stats.joblistSeen += 1;
      next.updatedAt = nowIso();
      return next;
    }

    if (payload.kind === 'detail') {
      next.stats.detailSeen += 1;
      const lid = payload.data?.zpData?.lid;
      const listJob = lid ? next.lidToJob[lid] : null;
      if (!listJob) return next;
      const keyword = normalizeKeyword(lid ? next.lidToKeyword[lid] : next.currentKeyword);
      const bucket = ensureBucket(next, keyword);
      const record = buildOutputRecord({
        listJob,
        detail: payload.data,
      });
      const jobUrl = record.extracted.job_url;
      if (!jobUrl) return next;
      if (bucket.seenJobUrls[jobUrl]) {
        return next;
      }
      bucket.seenJobUrls[jobUrl] = true;
      bucket.records.push(record);
      bucket.meta.saved_count = bucket.records.length;
      bucket.meta.updated_at = record.extracted.add_time;
      next.stats.savedCount = sumSavedCount(next.keywordBuckets);
      next.stats.lastSavedAt = record.extracted.add_time;
      next.updatedAt = record.extracted.add_time;
      return next;
    }

    return next;
  }

  function clearRecorderState(state) {
    const normalizedState = normalizeLegacyState(state);
    return createRecorderStateForKeyword(normalizedState.currentKeyword);
  }

  function getBucketKeysInOrder(state) {
    const orderedKeys = [];

    for (const keyword of state.keywordOrder || []) {
      const normalizedKeyword = normalizeKeyword(keyword);
      if (state.keywordBuckets[normalizedKeyword]) {
        orderedKeys.push(normalizedKeyword);
      }
    }

    for (const keyword of Object.keys(state.keywordBuckets || {})) {
      const normalizedKeyword = normalizeKeyword(keyword);
      if (!orderedKeys.includes(normalizedKeyword)) {
        orderedKeys.push(normalizedKeyword);
      }
    }

    return orderedKeys;
  }

  function buildDownloadPayload(state, options = {}) {
    const normalizedState = normalizeLegacyState(state);
    return getBucketKeysInOrder(normalizedState)
      .map(function (keyword) {
        const bucket = normalizedState.keywordBuckets[keyword];
        const raw = bucket.records.map(function (record) {
          return record.raw;
        });
        const extracted = bucket.records.map(function (record) {
          return record.extracted;
        });

        if (!raw.length && !extracted.length) {
          return null;
        }

        return {
          keyword,
          meta: {
            saved_count: bucket.records.length,
            started_at: bucket.meta.started_at || normalizedState.startedAt || nowIso(),
            updated_at: bucket.meta.updated_at || normalizedState.updatedAt || nowIso(),
            output_filename: options.outputFilename || 'boss_jobs_recorded.json',
          },
          raw,
          extracted,
        };
      })
      .filter(Boolean);
  }

  return {
    buildDownloadPayload,
    buildDownloadFilename,
    buildOutputRecord,
    clearRecorderState,
    createRecorderState,
    createRecorderStateForKeyword,
    reduceCapturedPayload,
    toOutputJob,
  };
});
