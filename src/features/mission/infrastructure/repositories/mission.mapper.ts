import type { MissionRow } from '../../../../infrastructure/database/schema';
import type { Mission, MissionStatus } from '../../domain/entities/mission';

export function toMission(row: MissionRow): Mission {
  return { ...row, status: row.status as MissionStatus };
}

export function toMissionRow(mission: Mission): MissionRow {
  return { ...mission };
}
