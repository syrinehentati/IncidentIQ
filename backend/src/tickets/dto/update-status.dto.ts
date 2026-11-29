import { IsIn } from 'class-validator';

/** Resolving goes through POST /tickets/:id/resolve so the fix is captured. */
export class UpdateStatusDto {
  @IsIn(['open', 'in_progress'])
  status!: 'open' | 'in_progress';
}
