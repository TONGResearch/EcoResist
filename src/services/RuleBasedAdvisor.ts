import { CRISIS_EVENT_BY_ID } from '../domain/entities/CrisisEvents';
import type { LocalizedText } from '../domain/models/types';
import type { AdvisorContext, AdvisorPort } from './contracts';

export class RuleBasedAdvisor implements AdvisorPort {
  getRoundBrief({ state, eventId }: AdvisorContext): LocalizedText {
    const event = CRISIS_EVENT_BY_ID.get(eventId);
    if (!event) {
      return { zh: '等待新的城市事件。', en: 'Waiting for the next city event.' };
    }
    const warningsZh: string[] = [];
    const warningsEn: string[] = [];
    if (state.metrics.budget < 35) {
      warningsZh.push('预算余量偏低');
      warningsEn.push('budget headroom is low');
    }
    if (state.metrics.stability < 60) {
      warningsZh.push('供能稳定性承压');
      warningsEn.push('supply stability is under pressure');
    }
    if (state.metrics.emissions > 250) {
      warningsZh.push('累积排放偏高');
      warningsEn.push('cumulative emissions are high');
    }
    const signalZh = warningsZh.length ? `当前还需注意：${warningsZh.join('、')}。` : '当前指标仍保有选择空间。';
    const signalEn = warningsEn.length ? `Also note: ${warningsEn.join('; ')}.` : 'Current indicators still leave room to choose.';
    return {
      zh: `AI 提醒：${event.description.zh} 建议比较供需缺口、预算门槛和长期反馈，并由你作出最终决定。${signalZh}`,
      en: `AI note: ${event.description.en} Compare the supply gap, budget threshold and long-term feedback; the final decision remains yours. ${signalEn}`,
    };
  }
}
