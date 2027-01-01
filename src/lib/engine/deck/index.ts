import { FOOD_EVENTS } from './food-events';
import { RESEARCH_EVENTS } from './research-events';
import type { EventCard } from '../types';
import { MASTER_EVENTS } from './master-events';
import { SOUTHERN_EVENTS } from './southern-events';
import { MONETARY_EVENTS } from './monetary-events';
import { ENERGY_EVENTS } from './energy-events';
import { AGRICULTURE_EVENTS } from './agriculture-events';
import { INDUSTRY_EVENTS } from './industry-events';
import { SOVEREIGNTY_EVENTS } from './sovereignty-events';
import { SERVICES_EVENTS } from './services-events';
import { DISASTER_EVENTS } from './disaster-events';
import { DEBT_EVENTS } from './debt-events';
import { DEVELOPMENT_EVENTS } from './development-events';
import { REGIONAL_CHAINS } from './regional-chains';

export {
  RESEARCH_EVENTS,
  FOOD_EVENTS,
  REGIONAL_CHAINS,
  DEVELOPMENT_EVENTS,
  MASTER_EVENTS,
  SOUTHERN_EVENTS,
  MONETARY_EVENTS,
  ENERGY_EVENTS,
  AGRICULTURE_EVENTS,
  INDUSTRY_EVENTS,
  SOVEREIGNTY_EVENTS,
  SERVICES_EVENTS,
  DISASTER_EVENTS,
  DEBT_EVENTS,
};

/** Stable card IDs are also used by saved campaigns. Append new decks here. */
export const ALL_EVENTS: EventCard[] = [
  ...MASTER_EVENTS,
  ...SOUTHERN_EVENTS,
  ...MONETARY_EVENTS,
  ...ENERGY_EVENTS,
  ...AGRICULTURE_EVENTS,
  ...INDUSTRY_EVENTS,
  ...SOVEREIGNTY_EVENTS,
  ...SERVICES_EVENTS,
  ...DISASTER_EVENTS,
  ...DEBT_EVENTS,
  ...REGIONAL_CHAINS,
  ...DEVELOPMENT_EVENTS,
  ...RESEARCH_EVENTS,
  ...FOOD_EVENTS,
];
