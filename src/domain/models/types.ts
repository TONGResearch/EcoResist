export type Language = 'zh' | 'en';

export type GamePhase = 'welcome' | 'pretest' | 'briefing' | 'game' | 'result';

export type DistrictId =
  | 'jiancaoping'
  | 'xinghualing'
  | 'yingze'
  | 'wanbailin'
  | 'xiaodian'
  | 'jinyuan';

export interface LocalizedText {
  zh: string;
  en: string;
}

export interface MetricSnapshot {
  stability: number;
  budget: number;
  emissions: number;
  resilience: number;
  satisfaction: number;
}

export interface InfrastructureState {
  solarCapacity: number;
  windCapacity: number;
  storageCapacity: number;
  storageCharge: number;
  gridRedundancy: number;
  drainage: number;
  efficiency: number;
  preparedness: number;
  fieldVerification: number;
  localKnowledge: number;
  cleanHeat: number;
  renewableShare: number;
}

export type InfrastructureKey = keyof InfrastructureState;

export interface ActionEffect {
  cost: number;
  supply: number;
  demandReduction: number;
  fossilEnergy: number;
  importEnergy: number;
  storageUse: number;
  stability: number;
  emissions: number;
  resilience: number;
  satisfaction: number;
  preparedness: number;
  fieldVerification: number;
  localKnowledge: number;
  longTermSavings: number;
  actionFit: number;
  upgrades: Partial<InfrastructureState>;
}

export interface CrisisProfile {
  demandMultiplier: number;
  renewableMultiplier: number;
  hazard: number;
  exposure: number;
  baseLoss: number;
  carbonPressure: number;
}

export interface SupplyBreakdown {
  demand: number;
  renewable: number;
  dispatchable: number;
  imports: number;
  storage: number;
  actionSupply: number;
  available: number;
  unserved: number;
  operationalStability: number;
}

export interface RiskBreakdown {
  preparedness: number;
  actionFit: number;
  impactRisk: number;
  avoidedLoss: number;
  realizedLoss: number;
}

export interface RoundHistoryItem {
  round: number;
  eventId: string;
  actionId: string;
  district: DistrictId;
  before: MetricSnapshot;
  after: MetricSnapshot;
  supply: SupplyBreakdown;
  risk: RiskBreakdown;
  summary: LocalizedText;
}

export interface GameState {
  version: 1;
  sessionId: string;
  language: Language;
  consent: boolean;
  phase: GamePhase;
  round: number;
  maxRounds: number;
  rngState: number;
  metrics: MetricSnapshot;
  infrastructure: InfrastructureState;
  currentEventId?: string;
  currentEventStartedAt?: number;
  history: RoundHistoryItem[];
  failures: number;
  preTestAnswers: number[];
  preTestScore: number;
  postTestAnswers: number[];
  postTestScore: number;
}

export type DistrictOperatingStatus = 'normal' | 'watch' | 'critical' | 'recovering';

export interface DistrictTelemetry {
  districtId: DistrictId;
  power: number;
  demand: number;
  reserve: number;
  risk: number;
  condition: number;
  trend: number;
  status: DistrictOperatingStatus;
  isIncidentDistrict: boolean;
}

export interface DecisionTiming {
  elapsedSeconds: number;
  remainingSeconds: number;
  overdueSeconds: number;
  escalation: number;
  impactGrowth: number;
}

export type OutcomeId = 'balanced' | 'high-carbon' | 'green-fragile' | 'unstable';

export interface Outcome {
  id: OutcomeId;
  title: LocalizedText;
  eyebrow: LocalizedText;
  description: LocalizedText;
  accent: string;
}

export interface RoundResolution {
  state: GameState;
  historyItem: RoundHistoryItem;
  deltas: MetricSnapshot;
  advisor: LocalizedText;
  isTerminal: boolean;
  terminalReason?: LocalizedText;
}
