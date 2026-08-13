import { DISTRICTS } from '../../data/districts';
import type { BaseCrisisEvent } from '../models/BaseCrisisEvent';
import type {
  DecisionTiming,
  DistrictId,
  DistrictTelemetry,
  GameState,
} from '../models/types';
import { clamp, roundTo } from '../../utils/math';

export const INCIDENT_RESPONSE_SECONDS = 60;

const DISTRICT_BASELINES: Record<DistrictId, { demand: number; supply: number; risk: number }> = {
  jiancaoping: { demand: 68, supply: 78, risk: 24 },
  xinghualing: { demand: 82, supply: 88, risk: 28 },
  yingze: { demand: 76, supply: 82, risk: 31 },
  wanbailin: { demand: 61, supply: 72, risk: 22 },
  jinyuan: { demand: 58, supply: 68, risk: 20 },
  xiaodian: { demand: 91, supply: 98, risk: 27 },
};

export function getDecisionTiming(startedAt: number | undefined, now = Date.now()): DecisionTiming {
  const safeStartedAt = startedAt ?? now;
  const elapsedSeconds = Math.max(0, (now - safeStartedAt) / 1000);
  const remainingSeconds = Math.max(0, INCIDENT_RESPONSE_SECONDS - elapsedSeconds);
  const overdueSeconds = Math.max(0, elapsedSeconds - INCIDENT_RESPONSE_SECONDS);
  const escalation = clamp(elapsedSeconds / INCIDENT_RESPONSE_SECONDS, 0, 2);
  return {
    elapsedSeconds: roundTo(elapsedSeconds, 1),
    remainingSeconds: roundTo(remainingSeconds, 1),
    overdueSeconds: roundTo(overdueSeconds, 1),
    escalation: roundTo(escalation, 2),
    impactGrowth: roundTo(escalation * 18 + Math.max(0, escalation - 1) * 22, 1),
  };
}

export function simulateDistricts(
  state: GameState,
  event: BaseCrisisEvent,
  now = Date.now(),
): DistrictTelemetry[] {
  const timing = getDecisionTiming(state.currentEventStartedAt, now);
  const globalSupplyFactor = 0.72 + state.metrics.stability / 360;
  const resilienceShield = state.metrics.resilience * 0.12;

  return DISTRICTS.map((district, index) => {
    const baseline = DISTRICT_BASELINES[district.id];
    const phase = now / 4300 + index * 1.37 + state.round * 0.61;
    const liveDemandWave = Math.sin(phase) * 2.8 + Math.sin(phase * 0.43) * 1.4;
    const liveSupplyWave = Math.cos(phase * 0.76) * 2.2;
    const isIncidentDistrict = district.id === event.district;
    const incidentDemand = isIncidentDistrict
      ? baseline.demand * (event.profile.demandMultiplier - 1) * (0.62 + timing.escalation * 0.46)
      : 0;
    const renewableLoss = isIncidentDistrict
      ? baseline.supply * (1 - event.profile.renewableMultiplier) * (0.48 + timing.escalation * 0.34)
      : 0;
    const demand = Math.max(20, baseline.demand + liveDemandWave + incidentDemand);
    const power = Math.max(
      12,
      baseline.supply * globalSupplyFactor + liveSupplyWave - renewableLoss + state.infrastructure.gridRedundancy * 5,
    );
    const reserve = power - demand;
    const backgroundRisk = baseline.risk + Math.max(0, -reserve) * 0.7 + (100 - state.metrics.stability) * 0.12;
    const incidentRisk = isIncidentDistrict
      ? event.profile.hazard * 34 + event.profile.exposure * 22 + timing.impactGrowth
      : 0;
    const risk = clamp(backgroundRisk + incidentRisk - resilienceShield, 3, 100);
    const condition = clamp(100 - risk * 0.42 - Math.max(0, -reserve) * 0.55, 0, 100);
    const trend = isIncidentDistrict
      ? roundTo(0.18 + event.profile.hazard * 0.28 + timing.escalation * 0.13, 2)
      : roundTo(Math.sin(phase * 0.55) * 0.08, 2);
    const status = isIncidentDistrict
      ? 'critical'
      : risk >= 52
        ? 'watch'
        : 'normal';
    return {
      districtId: district.id,
      power: roundTo(power, 1),
      demand: roundTo(demand, 1),
      reserve: roundTo(reserve, 1),
      risk: roundTo(risk, 1),
      condition: roundTo(condition, 1),
      trend,
      status,
      isIncidentDistrict,
    };
  });
}
