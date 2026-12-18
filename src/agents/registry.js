// 실행 순서의 단일 진실 공급원. M6=paperAgent, M7=planAgent 추가.
import { profileAgent } from './profileAgent.js';
import { ideaAgent } from './ideaAgent.js';
import { designAgent } from './designAgent.js';
import { equipmentAgent } from './equipmentAgent.js';
import { zeusAgent } from './zeusAgent.js';
import { paperAgent } from './paperAgent.js';
import { planAgent } from './planAgent.js';
import { evaluationStage } from './evaluationStage.js';

export const registry = [profileAgent, ideaAgent, designAgent, equipmentAgent, zeusAgent, paperAgent, planAgent, evaluationStage];

export const byId = Object.fromEntries(registry.map(a => [a.id, a]));
