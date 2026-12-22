import {length,boundsOfSegment,segmentFootprint} from './geometry.js';
import {synchronizeWallSegments,normalizeArchitecture} from '../adapters/legacyLayoutAdapter.js';
/** Phase 1 data model and compatibility API; phase 2 adds safe edit commands. */
export {synchronizeWallSegments,normalizeArchitecture,length,boundsOfSegment,segmentFootprint};
export function validateWallSegments(segments){
  const ids=new Set(), errors=[];
  for(const s of segments){
    if(!s.id || ids.has(s.id))errors.push(`Duplicate or missing wall segment ID: ${s.id}`);
    ids.add(s.id);
    if(!Number.isFinite(s.thickness)||s.thickness<=0)errors.push(`${s.id} wall thickness error`);
    if(!Number.isFinite(s.height)||s.height<=0)errors.push(`${s.id} wall height error`);
    if(![s.start.x,s.start.y,s.end.x,s.end.y].every(Number.isFinite)||length(s.start,s.end)<0.001)errors.push(`${s.id} coordinate error`);
  }
  return errors;
}
