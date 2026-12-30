/**
 * The API nests its readings and names some fields differently from this kit's types.
 * Each function here adds the typed names to a reply. Nothing the API sent is removed,
 * so code that already reads the reply's own names keeps working.
 */

type Reply = Record<string, any>;

const list = (value: any): any[] => (Array.isArray(value) ? value : []);

/** The payload of a reply that still has its `{ data }` wrapper, else the reply. */
export function payload(body: any): any {
  return body && body.data !== undefined ? body.data : body;
}

export function birthChart(body: any, ayanamsa: string): any {
  const chart: Reply = body?.chartData?.data;
  if (!chart) return body;
  return Object.assign(body, {
    ascendant: chart.ascendant?.sign,
    planets: list(chart.planets).map((p) => ({
      ...p,
      longitude: p.longitude ?? (p.signNumber ? (p.signNumber - 1) * 30 + p.degree : undefined),
      retrograde: p.isRetrograde,
    })),
    houses: list(chart.houses).map((h) => ({ ...h, number: h.house, lord: h.signLord })),
    ayanamsa: chart.ayanamsa ?? ayanamsa,
  });
}

export function dashas(body: any): any {
  const reply = payload(body);
  if (!reply?.maha_dasha) return reply;
  const period = (level: string) => (d: Reply) => ({
    planet: d.planet,
    startDate: d.start_date,
    endDate: d.end_date,
    durationYears: d.duration_years,
    level,
  });
  const now: Reply = reply.current_dasha ?? {};
  const maha = list(reply.maha_dasha).find((d) => d.planet === now.maha_dasha?.planet);
  const antar = list(maha?.antar_dasha).find((d) => d.planet === now.antar_dasha?.planet);
  return Object.assign(reply, {
    mahadashas: list(reply.maha_dasha).map(period('Mahadasha')),
    antardashas: list(maha?.antar_dasha).map(period('Antardasha')),
    pratyantardashas: list(antar?.pratyantar_dasha).map(period('Pratyantardasha')),
    currentDasha: now.maha_dasha?.planet,
  });
}

export function compatibility(body: any): any {
  const match: Reply = body?.compatibility;
  if (!match) return body;
  const factors: Reply = match.factors ?? {};
  return Object.assign(body, {
    totalScore: match.score,
    compatibilityLevel: match.matchResult,
    varna: factors.Varna,
    vashya: factors.Vasya,
    tara: factors.Tara,
    yoni: factors.Yoni,
    grahaMaitri: factors['Graha Maitri'],
    gana: factors.Gana,
    bhakoot: factors.Bhakoot,
    nadi: factors.Nadi,
  });
}

export function rajayogas(body: any): any {
  const reply = payload(body);
  if (!reply?.rajayogas) return reply;
  const yogas = list(reply.rajayogas).filter((y) => y.formed !== false).map((y) => ({
    ...y,
    strength: y.strength && y.strength[0].toUpperCase() + y.strength.slice(1),
  }));
  return Object.assign(reply, {
    yogas,
    totalCount: yogas.length,
    beneficialCount: yogas.length,
    maleficCount: 0,
  });
}

export function doshas(body: any): any {
  const reply = payload(body);
  if (!reply?.kaal_sarp_dosha && !reply?.mangal_dosha) return reply;
  const dosha = (d: Reply = {}) => ({
    present: d.has_dosha ?? null,
    type: d.type ?? d.dosha_type,
    severity: d.severity,
    description: d.description ?? d.interpretation?.currentStatus?.description,
    remedies: list(d.remedies),
    cancelled: d.is_cancelled ?? false,
  });
  return Object.assign(reply, {
    kaalSarpDosha: dosha(reply.kaal_sarp_dosha),
    mangalDosha: dosha(reply.mangal_dosha),
    // This call does not check Sade Sati: getSadeSati() does.
    sadeSati: { present: null },
    pitraDosha: dosha(reply.pitru_dosha),
  });
}

export function muhurtha(body: any, date: string, eventType: string): any {
  const reply = payload(body);
  if (!reply?.abhijit_muhurta && !reply?.choghadiya) return reply;
  const window = (quality: string, reason: string) => (t: Reply) => ({
    startTime: t.startsAt ?? t.start,
    endTime: t.endsAt ?? t.end,
    quality,
    reason: t.description
      ?? (t.choghadiya ? `${t.choghadiya.name} Choghadiya: ${t.choghadiya.meaning}` : reason),
  });
  const one = (t: Reply | undefined, quality: string, reason: string) =>
    (t ? [window(quality, reason)(t)] : []);
  const periods = [...list(reply.choghadiya?.day), ...list(reply.choghadiya?.night)];
  const ofKind = (kind: string) => periods.filter((p) => p.choghadiya?.vpiType === kind);
  const byStart = (a: Reply, b: Reply) => (a.startTime < b.startTime ? -1 : 1);
  return Object.assign(reply, {
    date: reply.date ?? date,
    eventType: reply.eventType ?? eventType,
    goodTimes: [
      ...one(reply.abhijit_muhurta, 'Excellent', 'Abhijit Muhurta'),
      ...one(reply.brahma_muhurta, 'Good', 'Brahma Muhurta'),
      ...ofKind('good').map(window('Good', '')),
    ].sort(byStart),
    badTimes: [
      ...one(reply.rahu_kaal, 'Avoid', 'Rahu Kaal'),
      ...ofKind('bad').map(window('Avoid', '')),
    ].sort(byStart),
    bestTime: reply.abhijit_muhurta?.startsAt ?? reply.abhijit_muhurta?.start,
  });
}

export function numerology(body: any): any {
  const reply = payload(body);
  const core: Reply = reply?.coreNumbers;
  if (!core) return reply;
  return Object.assign(reply, {
    lifePath: core.lifePath?.number,
    expression: core.destiny?.number,
    soulUrge: core.soulUrge?.number,
    personality: core.personality?.number,
    birthDay: core.birthday?.number,
    maturity: core.maturity?.number,
    luckyNumbers: core.lifePath?.luckyNumbers,
    luckyColors: core.lifePath?.luckyColors,
  });
}

export function zodiacAnimal(body: any): any {
  const reply = payload(body);
  return reply?.element ? Object.assign(reply, { yearElement: reply.element }) : reply;
}

export function bazi(body: any): any {
  const reply = payload(body);
  const chart: Reply = reply?.chart;
  if (!chart) return reply;
  return Object.assign(reply, {
    yearPillar: chart.yearPillar,
    monthPillar: chart.monthPillar,
    dayPillar: chart.dayPillar,
    hourPillar: chart.hourPillar,
    dayMaster: chart.dayMaster?.name,
  });
}

export function kua(body: any): any {
  const reply = payload(body);
  if (!reply?.auspicious) return reply;
  return Object.assign(reply, {
    auspiciousDirections: reply.auspicious,
    inauspiciousDirections: reply.inauspicious,
    bestDirections: {
      success: reply.shengQi,
      health: reply.tianYi,
      relationships: reply.yanNian,
      personal: reply.fuWei,
    },
  });
}

export function hexagram(body: any): any {
  const reply = payload(body);
  const drawn: Reply = reply?.hexagram;
  if (!drawn) return reply;
  return Object.assign(reply, {
    number: drawn.number,
    chineseName: drawn.chineseName,
    englishName: drawn.name,
    upperTrigram: drawn.trigrams?.upper,
    lowerTrigram: drawn.trigrams?.lower,
    judgment: drawn.judgment,
    image: drawn.image,
    movingLines: reply.changingLines,
    relatingHexagram: reply.resultingHexagram ?? undefined,
  });
}

export function crystals(body: any): any {
  const reply = payload(body);
  if (!reply?.crystals) return reply;
  const found = list(reply.crystals).map((c) => ({
    ...c,
    properties: c.healingProperties,
    chakra: list(c.chakras).join(', '),
    zodiacAffinity: c.zodiacSigns,
  }));
  // The reply is `{ crystals }`: keep that name readable on the typed array.
  return Object.defineProperty(found, 'crystals', { value: found, enumerable: false });
}

export function bodyGraph(body: any): any {
  const reply = payload(body);
  if (!reply?.activeGates) return reply;
  return Object.assign(reply, {
    openCenters: list(reply.undefinedCenters).map((c) => c.name),
    channels: reply.activeChannels,
    gates: reply.activeGates,
  });
}

export function unifiedMatch(body: any): any {
  const reply = payload(body);
  const gunas: Reply = reply?.ashtakoota;
  if (!gunas) return reply;
  const dosha = (name: string) => {
    const d = list(reply.doshas).find((x) => x.doshaName === name) ?? {};
    return { present: d.present, cancelled: d.cancelled, details: d.explanation };
  };
  return Object.assign(reply, {
    totalScore: gunas.totalScore,
    maxScore: gunas.maxScore,
    percentage: Math.round((gunas.totalScore / gunas.maxScore) * 1000) / 10,
    kootas: list(gunas.scores).map((k) => ({ ...k, name: k.koota, max: k.maxScore })),
    doshaAnalysis: {
      mangalDosha: dosha('Mangal Dosha'),
      nadiDosha: dosha('Nadi Dosha'),
      bhaKoot: dosha('Bhakoot Dosha'),
    },
    recommendation: reply.narrative,
  });
}

/** The reply is a list of the doshas checked; the typed names describe the first one the couple has. */
export function doshaCancellation(body: any): any {
  const reply = payload(body);
  if (!Array.isArray(reply)) return reply;
  const d: Reply = reply.find((x) => x.present) ?? reply[0] ?? {};
  return Object.assign(reply, {
    doshaType: d.doshaName,
    present: d.present,
    cancelled: d.cancelled,
    cancellationReasons: list(d.cancellationRules),
    severity: d.severity,
    explanation: d.explanation,
  });
}

/** The reply is a list of mantras; the typed names describe the first. */
export function mantra(body: any): any {
  const reply = payload(body);
  if (!Array.isArray(reply)) return reply;
  const first: Reply = reply[0] ?? {};
  return Object.assign(reply, {
    mantra: first.mantra,
    deity: first.deity,
    planet: first.planet,
    repetitions: first.repetitions,
    bestTime: first.bestDay,
  });
}

export function deity(body: any): any {
  const reply = payload(body);
  const ishta: Reply = reply?.ishtaDevata;
  if (!ishta) return reply;
  return Object.assign(reply, {
    deity: ishta.deity,
    reason: ishta.derivedFrom,
    associatedPlanet: ishta.atmakaraka,
  });
}

export function pastLife(body: any): any {
  const reply = payload(body);
  if (!reply?.rahuSign) return reply;
  return Object.assign(reply, {
    indicators: [
      { planet: 'Rahu', house: reply.rahuHouse, sign: reply.rahuSign },
      { planet: 'Ketu', house: reply.ketuHouse, sign: reply.ketuSign },
    ],
    interpretation: reply.summary,
  });
}

export function health(body: any): any {
  const reply = payload(body);
  if (!reply?.vulnerabilities) return reply;
  return Object.assign(reply, {
    vulnerableAreas: list(reply.vulnerabilities)
      .map((v) => ({ ...v, area: v.bodyArea, risk: v.severity })),
  });
}

export function career(body: any): any {
  const reply = payload(body);
  if (!reply?.primaryCareers) return reply;
  return Object.assign(reply, {
    suitableFields: [...list(reply.primaryCareers), ...list(reply.secondaryCareers)],
    tenthHouse: reply.tenthHouseSign,
    auspiciousPeriods: list(reply.careerTiming).map((p) => ({ ...p, description: p.influence })),
    guidance: reply.workStyle,
  });
}

/** The `X-Vedika-Voice-Meta` header: base64 of UTF-8 JSON. `atob` alone breaks every non-Latin letter. */
export function voiceMeta(header: string): any {
  try {
    const bytes = Uint8Array.from(atob(header), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return undefined;
  }
}

/** A drawn card sits under `card`, and `isReversed` beside it says which way up it fell. */
function tarotCardOf(drawn: any): any {
  if (!drawn?.card) return drawn;
  return Object.assign(drawn, {
    ...drawn.card,
    orientation: drawn.isReversed ? 'reversed' : 'upright',
    meaning: drawn.meaning ?? drawn.interpretation,
  });
}

export function tarotCardOfTheDay(body: any): any {
  const reply = payload(body);
  return reply?.cardOfTheDay ? Object.assign(reply, tarotCardOf({ ...reply.cardOfTheDay })) : reply;
}

export function tarotDraw(body: any): any {
  const reply = payload(body);
  const reading: Reply = reply?.reading;
  if (!reading) return reply;
  return Object.assign(reply, {
    spread: reading.spread?.id,
    question: reading.question ?? undefined,
    cards: list(reading.cards).map((c) => tarotCardOf({ ...c })),
    interpretation: reading.summary,
  });
}
