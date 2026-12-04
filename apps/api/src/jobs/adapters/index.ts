import type { JobSourceKind } from '@autoapply/shared';
import { ashby } from './ashby';
import { greenhouse } from './greenhouse';
import { lever } from './lever';
import type { SourceAdapter } from './types';

export const ADAPTERS: Record<JobSourceKind, SourceAdapter> = { greenhouse, lever, ashby };
export type { RawJob, SourceAdapter } from './types';
